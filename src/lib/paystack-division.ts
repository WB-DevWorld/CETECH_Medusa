import { randomUUID } from "node:crypto"
import { MedusaError } from "@medusajs/framework/utils"
import type { Core } from "./paystack-core"

/**
 * How a payment in a store of the storefront platform is divided (CM-071). A store with one seller is never asked about:
 * its account and the platform's fee are in `core`, so it sells while the platform is away. For a marketplace the
 * platform is asked once, for this basket. Without a good answer no payment begins.
 */
export type Division = { reference?: string; shares: { account: string; share: number }[]; bearer: string | null }
/** What the payment module needs. `total`: the pesewas that were divided. */
export type Going = Division & Pick<Core, "returnTo" | "label"> & { total: number }
export type Basket = {
  session: string
  shop: string | null
  currency: string
  total: number
  test: boolean
  lines: { id: string; variant: string | null; title: string; total: number; tax: number }[]
  deliveries: { id: string; name: string; profile: string | null; total: number; tax: number }[]
}

const CORE_WAIT_MS = 2_000
const KEPT_MS = 60_000
const LATER = "The payment can't begin at this moment. Your basket is kept. Please try again in a minute."
export const NOT_YET = "This shop can't take payments yet"
const refuse = (words: string): never => { throw new MedusaError(MedusaError.Types.NOT_ALLOWED, words) }

export const numberOf = (x: unknown): number => Number(typeof x === "object" && x !== null && "numeric" in x ? (x as { numeric: unknown }).numeric : x ?? 0)

/** For a store with one seller. The platform's fee is on the whole payment. */
export function singleDivision(core: Core, currency: string, total: number): Division {
  if (!core.receiving) return refuse(NOT_YET)
  if (core.receiving === "main") return { shares: [], bearer: null }
  if (core.currency !== currency) return refuse("This shop can't take payments in this currency")
  const fee = Math.min(total, Math.round((total * (core.percent ?? 0)) / 10_000) + (core.fixed ?? 0))
  // Paystack takes no share of nothing. The whole payment is the fee then.
  return total > fee ? { shares: [{ account: core.receiving, share: total - fee }], bearer: core.receiving } : { shares: [], bearer: null }
}

/** For a marketplace. */
export async function askCore(channel: string, basket: Basket, env: Record<string, string | undefined> = process.env): Promise<Division> {
  const url = env.CORE_URL?.trim(), key = env.CORE_QUOTE_KEY?.trim()
  if (!url || !key) return refuse(NOT_YET)
  let answer: Response, said: any
  try {
    answer = await fetch(`${url.replace(/\/+$/, "")}/medusa/quotes`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(CORE_WAIT_MS),
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ channel, ...basket }),
    })
    said = await answer.json()
  } catch { return refuse(LATER) }
  // 409: words for the shopper, such as that a seller has paused.
  if (answer.status === 409 && typeof said?.error === "string") return refuse(said.error)
  const shares = said?.shares
  const good = answer.ok
    && /^core-[0-9a-f-]{36}$/.test(said?.reference)
    && Array.isArray(shares)
    && shares.every((s: any) => typeof s?.account === "string" && Number.isSafeInteger(s.share) && s.share > 0)
    && shares.reduce((sum: number, s: any) => sum + s.share, 0) <= basket.total
    && (said.bearer === null || shares.some((s: any) => s.account === said.bearer))
  return good ? { reference: said.reference, shares, bearer: said.bearer } : refuse(LATER)
}

/**
 * The way from the request to the payment module, inside this process. A payment session's data is sent to the shopper's
 * browser, and what a seller pays the store is nobody else's business. So only a ticket goes into the data.
 */
const kept = new Map<string, { going: Going; until: number }>()
export function keep(going: Going): string {
  for (const [ticket, { until }] of kept) if (until < Date.now()) kept.delete(ticket)
  const ticket = randomUUID()
  kept.set(ticket, { going, until: Date.now() + KEPT_MS })
  return ticket
}
/** Once only. */
export function take(ticket: string): Going | null {
  const found = kept.get(ticket)
  kept.delete(ticket)
  return found && found.until >= Date.now() ? found.going : null
}

/** What Paystack gets beside the amount. */
export function paystackSplit(division: Division, currency: string, session: string) {
  const { reference, shares, bearer } = division
  return {
    ...(reference ? { reference } : {}),
    ...(shares.length ? {
      split: {
        name: `core ${session}`.slice(0, 100),
        type: "flat",
        currency,
        subaccounts: shares.map((s) => ({ subaccount: s.account, share: s.share })),
        ...(bearer ? { bearer_type: "subaccount", bearer_subaccount: bearer } : { bearer_type: "account" }),
      },
    } : {}),
  }
}
