// The messages to CETECH's own shop after order.placed: paid, ready to collect, sent, cancelled, refunded (CM-053, issue 67).
// They are signed and shaped like order.placed (./bridge-webhook.ts). Two things differ. The id is worked
// out from what happened, not drawn by chance, so a message that is sent again, or an event that Medusa
// repeats, carries the same id and the shop can drop it. And they wait in the shop's own line, which sends them
// again for about a day while the shop doesn't take them (./outgoing.ts, CM-066). So they can come out of order.
//
// Which of Medusa's events (2.24.3) each message comes from:
// - payment.captured {payment id}: staff confirmed a Mobile Money payment, or captured one on the order.
//   It also comes for a part of the money; the shop is told when all of the payment is in.
// - Paystack sends no such event: its money is taken while the order is being made. So order.placed is
//   listened to as well, and an order whose Paystack payment is captured by then is paid.
// - order.fulfillment_created {order id, fulfilment id}: only a fulfilment that carries the Bridge's mark is
//   ready to collect. The Bridge makes it when staff have set the goods aside, with the mark from the start,
//   and Medusa has no way to add one later. A fulfilment made in Admin has no mark: nobody has said "ready".
// - shipment.created {fulfilment id}: staff or the Bridge marked a parcel as sent. One for each parcel.
// - order.canceled {order id}: also when a Mobile Money order is rejected or runs out. Money paid back
//   by a cancellation has no event of its own: `payment_status` in this message says it.
// - payment.refunded {payment id}: each refund made on the payment itself.
//
// This file needs no Medusa, so the tests can run it directly.

import { createHash, type UUID } from "node:crypto"
import type { BridgeEvent } from "./bridge-webhook"
import type { ShopTopic } from "./launch-checks"

/** Medusa's events, and the message each can become. */
export const SHOP_EVENTS: Record<string, ShopTopic> = {
  "order.placed": "order.paid",
  "payment.captured": "order.paid",
  "order.fulfillment_created": "order.ready_to_collect",
  "shipment.created": "order.sent",
  "order.canceled": "order.canceled",
  "payment.refunded": "order.refunded",
}

type Parcel = { metadata?: Record<string, unknown> | null; canceled_at?: unknown; delivered_at?: unknown }

/**
 * Whether the customer can come for these goods now: marked by the Bridge (CETECH-ERPNext issue 204), and not
 * taken back or handed over meanwhile, which a later try would otherwise tell too late.
 */
export const readyToCollect = (parcel: Parcel | null | undefined): boolean =>
  !!parcel?.metadata?.cetech_ready_to_collect && !parcel.canceled_at && !parcel.delivered_at

export type Tracking = { number: string | null; url: string | null }
export type ShopEvent = BridgeEvent & { refund_id?: string; tracking?: Tracking[]; no_notification?: true }

/** The same id for the same thing, always: in the shape of the ids that order.placed has. */
export function messageId(topic: ShopTopic, about: string): UUID {
  const h = createHash("sha256").update(`${topic}:${about}`).digest("hex")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

/** A parcel's tracking. Medusa Admin writes "#" where staff left the link empty, so only a web address is a link. */
export function trackingOf(labels: ({ tracking_number?: string | null; tracking_url?: string | null } | null)[] | null | undefined): Tracking[] {
  return (labels ?? [])
    .map((label) => ({ number: label?.tracking_number?.trim() || null, url: /^https?:\/\/\S+$/i.test(label?.tracking_url?.trim() ?? "") ? label!.tracking_url!.trim() : null }))
    .filter((t) => t.number || t.url)
}

type Refund = { id: string; created_at: string | Date }

/** The refund an event is about. The event names only the payment, which may have been refunded again before a later try. */
export function refundOf(refunds: (Refund | null)[] | null | undefined, happened: Date): Refund | undefined {
  const made = (refunds ?? []).filter((r): r is Refund => !!r).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))
  return made.filter((r) => +new Date(r.created_at) <= +happened).at(-1) ?? made[0]
}
