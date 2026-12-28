// Signed order webhooks to the Commerce Bridge (docs/handover/MEDUSA-FOR-THE-BRIDGE.md).
//
// When an order is placed, paid, refunded, cancelled, fulfilled or completed, Medusa tells the
// Bridge at once, so it does not wait for its hourly read. The message is small on purpose: the
// order's id, numbers and states, never the customer's details. The Bridge reads the order
// itself with its key, as it does today, so a lost or late message changes nothing that its
// hourly read would not put right.
//
// Signing (HMAC-SHA256, the same family as WooCommerce's webhooks the Bridge already takes):
//   X-Medusa-Signature = base64( HMAC-SHA256( secret, `${X-Medusa-Timestamp}.${raw body}` ) )
// The timestamp (whole seconds since 1970, UTC) is inside what is signed, so a message replayed
// later can be turned away: the Bridge should refuse one more than 5 minutes old.
//
// This file needs no Medusa, so the tests can run it directly.

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"

export type WebhookConfig = { url: string; secret: string }
export type OrderFacts = {
  id: string
  display_id?: number | null
  status?: string | null
  payment_status?: string | null
  fulfillment_status?: string | null
  sales_channel_id?: string | null
  currency_code?: string | null
  created_at?: unknown
  updated_at?: unknown
  canceled_at?: unknown
}
export type BridgeEvent = {
  id: string
  topic: string
  occurred_at: string
  order: OrderFacts
  payment_id?: string
  fulfillment_id?: string
}
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal; redirect?: "manual" }) => Promise<{ status: number; text(): Promise<string> }>

/** The Medusa events sent to the Bridge, and the subscriber's list of them. */
export const BRIDGE_TOPICS = [
  "order.placed",
  "order.canceled",
  "order.completed",
  "order.archived",
  "order.fulfillment_created",
  "order.fulfillment_canceled",
  "payment.captured",
  "payment.refunded",
] as const

export const MIN_SECRET_LENGTH = 32

const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|host\.docker\.internal)(:\d+)?(\/|$)/

/**
 * Off unless BRIDGE_WEBHOOK_URL (https) and BRIDGE_WEBHOOK_SECRET (32 characters or more) are set.
 * CETECH's own shop has the same two settings under its own name (../subscribers/shop-order-webhook.ts).
 */
export function webhookConfig(env: Record<string, string | undefined> = process.env, receiver: "BRIDGE" | "CETECH_ORDER" = "BRIDGE"): WebhookConfig | null {
  const url = env[`${receiver}_WEBHOOK_URL`]?.trim()
  const secret = env[`${receiver}_WEBHOOK_SECRET`]?.trim()
  if (!url || !secret || secret.length < MIN_SECRET_LENGTH) return null
  if (!url.startsWith("https://") && !LOCAL.test(url)) return null
  return { url, secret }
}

export function signatureOf(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`, "utf8").digest("base64")
}

/** What the Bridge does with a message, in code: for its own tests and for ours. */
export function isGenuine(secret: string, timestamp: string, body: string, signature: string, nowSeconds = Math.floor(Date.now() / 1000), maxAgeSeconds = 300): boolean {
  if (!/^\d{1,12}$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > maxAgeSeconds) return false
  const expected = Buffer.from(signatureOf(secret, timestamp, body))
  const given = Buffer.from(String(signature || ""))
  return expected.length === given.length && timingSafeEqual(expected, given)
}

const iso = (value: unknown): string | null => {
  if (value == null) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** The message for one event. Only the order's id, numbers and states: no names, emails or addresses. */
export function buildEvent(topic: string, order: OrderFacts, extra: { payment_id?: string; fulfillment_id?: string } = {}, now = new Date(), id = randomUUID()): BridgeEvent {
  return {
    id,
    topic,
    occurred_at: now.toISOString(),
    order: {
      id: order.id,
      display_id: order.display_id ?? null,
      status: order.status ?? null,
      payment_status: order.payment_status ?? null,
      fulfillment_status: order.fulfillment_status ?? null,
      sales_channel_id: order.sales_channel_id ?? null,
      currency_code: order.currency_code ? String(order.currency_code).toUpperCase() : null,
      created_at: iso(order.created_at),
      updated_at: iso(order.updated_at),
      canceled_at: iso(order.canceled_at),
    },
    ...(extra.payment_id ? { payment_id: extra.payment_id } : {}),
    ...(extra.fulfillment_id ? { fulfillment_id: extra.fulfillment_id } : {}),
  }
}

type Answer = { ok: boolean; status: number; body: string }
const seconds = () => Math.floor(Date.now() / 1000)

/** Sends one message once. Any 2xx is taken; status 0 is no answer at all. Redirects are not followed. */
export async function sendOnce(config: WebhookConfig, event: { id: string; topic: string }, fetcher: Fetch = fetch as unknown as Fetch, clock = seconds): Promise<Answer> {
  const body = JSON.stringify(event)
  const timestamp = String(clock())
  try {
    const response = await fetcher(config.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "CETECH-Medusa-Webhooks",
        "x-medusa-topic": event.topic,
        "x-medusa-event-id": event.id,
        "x-medusa-timestamp": timestamp,
        "x-medusa-signature": signatureOf(config.secret, timestamp, body),
      },
      body,
      signal: AbortSignal.timeout(10_000),
      redirect: "manual",
    })
    return { ok: response.status >= 200 && response.status < 300, status: response.status, body: (await response.text()).slice(0, 300) }
  } catch (error) {
    return { ok: false, status: 0, body: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * Sends one message, trying up to 3 times. A redirect or other 4xx (401: the secrets differ; 404: the store is
 * off at the Bridge) will not improve by trying again and is returned; network errors, 429
 * and 5xx are tried again. Every try carries the same event id, so the Bridge keeps one.
 */
export async function sendEvent(config: WebhookConfig, event: { id: string; topic: string }, fetcher: Fetch = fetch as unknown as Fetch, wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), clock = seconds): Promise<Answer> {
  let last: Answer = { ok: false, status: 0, body: "" }
  for (let attempt = 1; attempt <= 3; attempt++) {
    last = await sendOnce(config, event, fetcher, clock)
    if (last.ok || !mayImprove(last.status)) return last
    if (attempt < 3) await wait(1000 * 2 ** attempt)
  }
  return last
}

/** Whether sending again later can help: no answer (0), too busy, or an error on the receiver's side. */
export const mayImprove = (status: number): boolean => status === 0 || status === 429 || status >= 500
