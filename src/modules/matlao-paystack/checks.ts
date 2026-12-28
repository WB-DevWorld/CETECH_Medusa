// Pure checks for the Paystack provider (M-117), kept apart so they can be tested
// without Medusa running.

/** Paystack wants whole pesewas (1 GHS = 100). Medusa keeps major units as decimals. */
export function toSubunit(amount: unknown): number {
  const value = typeof amount === "object" && amount !== null && "numeric" in amount
    ? Number((amount as { numeric: unknown }).numeric)
    : Number(amount)
  if (!Number.isFinite(value) || value <= 0) throw new Error("The amount to charge must be more than zero")
  return Math.round(value * 100)
}

export type ExpectedCharge = { matlaoAmount?: unknown; matlaoCurrency?: unknown }
export type PaystackTransaction = { amount?: unknown; currency?: unknown; status?: unknown; domain?: unknown }

export type PaystackMode = "test" | "live"

/** Whether this key moves real money. */
export function keyMode(secretKey: unknown): PaystackMode | null {
  return /^sk_(test|live)_/.exec(String(secretKey ?? ""))?.[1] as PaystackMode | undefined ?? null
}

/**
 * Whether one payment is test or real money: Paystack's own word once it has answered (`domain`),
 * before that the key that started it. Never the key in use now, which may have been changed since.
 * Null when neither is known.
 */
export function paymentMode(session: Record<string, any> | null | undefined): PaystackMode | null {
  const said = session?.paystackTxData?.domain ?? session?.matlaoMode
  return said === "test" || said === "live" ? said : null
}

type OrderPayment = { data?: Record<string, unknown> | null; canceled_at?: unknown } | null
type PaidOrder = { payment_collections?: ({ payments?: OrderPayment[] | null } | null)[] | null }

/**
 * Whether an order was paid with test or real money. Any real payment makes it `live`. It is `test`
 * only when every payment says so. Null when nobody knows, as for manual Mobile Money, which has no
 * such mark, or when nothing was paid.
 */
export function modeOfOrder(order: PaidOrder): PaystackMode | null {
  const payments = (order.payment_collections ?? []).flatMap((c) => c?.payments ?? []).filter((p) => p && !p.canceled_at)
  const modes = payments.map((p) => paymentMode(p?.data))
  if (modes.includes("live")) return "live"
  return modes.length && modes.every((mode) => mode === "test") ? "test" : null
}

/**
 * A successful Paystack transaction counts only if it is for exactly the amount and
 * currency this payment session asked for. Paystack's hosted page fixes the amount,
 * but a session can be re-initiated after the basket changes, and an old reference
 * must never pay for a bigger basket.
 */
export function chargeMatches(expected: ExpectedCharge, tx: PaystackTransaction): { ok: true } | { ok: false; reason: string } {
  const wantAmount = Number(expected.matlaoAmount)
  const wantCurrency = String(expected.matlaoCurrency ?? "").toUpperCase()
  if (!Number.isInteger(wantAmount) || wantAmount <= 0 || !wantCurrency) {
    return { ok: false, reason: "The payment session does not record what it should charge" }
  }
  if (Number(tx.amount) !== wantAmount) return { ok: false, reason: `Paystack charged ${tx.amount}, expected ${wantAmount}` }
  if (String(tx.currency ?? "").toUpperCase() !== wantCurrency) return { ok: false, reason: `Paystack charged in ${tx.currency}, expected ${wantCurrency}` }
  return { ok: true }
}

/**
 * Whether Paystack refused to start a payment because of the shopper's email address. The provider's
 * client throws a plain Error with Paystack's status code and words; only a 400 about the email counts.
 */
export function emailRefused(error: unknown): boolean {
  return /status code 400:.*\bemail\b/i.test(error instanceof Error ? error.message : "")
}

/** Only these Paystack channels are offered: MoMo and card (M-117 default). */
export const CHANNELS = ["mobile_money", "card"] as const

/** The callback must be an absolute https address (http only for localhost). */
export function safeCallback(url: unknown): string | undefined {
  if (typeof url !== "string" || !url) return undefined
  try {
    const parsed = new URL(url)
    if (parsed.protocol === "https:") return parsed.toString()
    if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) return parsed.toString()
  } catch { /* fall through */ }
  return undefined
}

type RefundAtPaystack = { id?: unknown; transaction?: unknown; amount?: unknown; status?: unknown }

/** Paystack's ids of the refunds this payment knows. Before CM-068 only the newest was kept, in the place of the transaction. */
export function knownRefunds(data: Record<string, any> | null | undefined): string[] {
  if (Array.isArray(data?.matlaoRefunds)) return data.matlaoRefunds.map(String)
  const newest = data?.paystackTxData?.id
  return newest && String(newest) !== String(data?.paystackTxId) ? [String(newest)] : []
}

/**
 * A refund of this amount that Paystack has made and this payment doesn't know, because its answer was lost
 * or because somebody made it in Paystack's dashboard (CM-068). It is the refund that is asked for now.
 */
export function unknownRefund<T extends RefundAtPaystack>(list: T[], asked: { transaction: unknown; amount: number; known: string[] }): T | undefined {
  return list.find((r) => r.id && r.status !== "failed" && String(r.transaction) === String(asked.transaction) && Number(r.amount) === asked.amount && !asked.known.includes(String(r.id)))
}
