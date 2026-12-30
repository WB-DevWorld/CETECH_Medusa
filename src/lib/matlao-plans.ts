// Matlao's own paid plans, paid through Medusa (CM-032, docs/handover/MATLAO-PLAN-PAYMENTS.md).
//
// Matlao decides who is on which plan, what it costs and when it ends. For each of its invoices it
// asks Medusa, server to server, to take one exact amount; Medusa takes it through Paystack, keeps
// the order, and tells Matlao with a signed message. Matlao reads the payment back before it changes
// a plan. A renewal is a new invoice, so a new order; nobody's card is charged automatically.
//
// The caller sets the price, so this is never on the public Store API: it needs MATLAO_PLANS_SECRET.
// Everything is off until that is set (plansConfig in ./launch-checks.ts). Pure parts only (no Medusa imports), so the tests run them.

import { createHash, timingSafeEqual } from "node:crypto"

export const PLANS_CHANNEL = "Matlao plans"
/** Marks the payment for the Paystack provider: which page the member returns to, and its label. */
export const PLAN_PURPOSE = "matlao-plan"

/** True for `Authorization: Bearer <secret>`; compared in constant time. */
export function isMatlao(authorization: unknown, secret: string): boolean {
  const given = typeof authorization === "string" && authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : ""
  const hash = (value: string) => createHash("sha256").update(value).digest()
  return given.length > 0 && timingSafeEqual(hash(given), hash(secret))
}

/** A top-up of the member's Matlao wallet, paid like a plan. */
export const WALLET = "Wallet"

export const INTERVALS = ["monthly", "quarterly", "annual", "once"] as const
export const KINDS = ["new", "upgrade", "renewal", "reactivation", "top_up"] as const
export type PlanPaymentRequest = {
  invoice_id: string
  plan: string
  interval: (typeof INTERVALS)[number]
  kind: (typeof KINDS)[number]
  amount_minor: number
  currency: "GHS"
  email: string
  name: string | null
}

export class PlanRequestError extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** GHS 100,000: far above any plan, low enough to stop a slip of the decimal point. */
export const MAX_AMOUNT_MINOR = 10_000_000

export const isInvoiceId = (value: unknown): value is string => typeof value === "string" && UUID.test(value)

/** Checks Matlao's request. Throws PlanRequestError with a plain message. */
export function parsePlanPayment(body: unknown): PlanPaymentRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new PlanRequestError("The body must be a JSON object.")
  const b = body as Record<string, unknown>
  const allowed = ["invoice_id", "plan", "interval", "kind", "amount_minor", "currency", "email", "name"]
  const unknown = Object.keys(b).filter((k) => !allowed.includes(k))
  if (unknown.length) throw new PlanRequestError(`Unknown field(s): ${unknown.join(", ")}.`)
  if (!isInvoiceId(b.invoice_id)) throw new PlanRequestError("invoice_id must be the Matlao invoice's id (a lower-case UUID).")
  if (typeof b.plan !== "string" || !/^[A-Za-z][A-Za-z0-9]{0,19}$/.test(b.plan)) throw new PlanRequestError("plan must be the plan's name, such as Plus.")
  if (!INTERVALS.includes(b.interval as never)) throw new PlanRequestError(`interval must be one of ${INTERVALS.join(", ")}.`)
  if (!KINDS.includes(b.kind as never)) throw new PlanRequestError(`kind must be one of ${KINDS.join(", ")}.`)
  // A wallet top-up buys no plan and has no period: the three go together or not at all.
  const topUp = [b.plan === WALLET, b.interval === "once", b.kind === "top_up"]
  if (topUp.includes(true) && topUp.includes(false)) throw new PlanRequestError('A wallet top-up is plan "Wallet", interval "once" and kind "top_up", all three.')
  if (typeof b.amount_minor !== "number" || !Number.isSafeInteger(b.amount_minor) || b.amount_minor <= 0 || b.amount_minor > MAX_AMOUNT_MINOR) {
    throw new PlanRequestError(`amount_minor must be a whole number of pesewas from 1 to ${MAX_AMOUNT_MINOR}.`)
  }
  if (b.currency !== "GHS") throw new PlanRequestError("currency must be GHS.")
  if (typeof b.email !== "string" || b.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) throw new PlanRequestError("email must be the member's email address; Paystack sends the receipt there.")
  if (b.name !== undefined && b.name !== null && (typeof b.name !== "string" || b.name.length > 200)) throw new PlanRequestError("name must be text of at most 200 characters.")
  return {
    invoice_id: b.invoice_id, plan: b.plan, interval: b.interval as PlanPaymentRequest["interval"], kind: b.kind as PlanPaymentRequest["kind"],
    amount_minor: b.amount_minor, currency: "GHS", email: b.email.trim(), name: typeof b.name === "string" && b.name.trim() ? b.name.trim() : null,
  }
}

/** The SKU of a plan, the same as its ERPNext Item code: Plus -> MATLAO-PLAN-PLUS. */
export const planSku = (plan: string) => `MATLAO-PLAN-${plan.toUpperCase()}`

/** The fields that must not change when Matlao asks again for the same invoice. */
export function samePayment(held: Pick<PlanPaymentRequest, "plan" | "interval" | "kind" | "amount_minor" | "currency">, asked: PlanPaymentRequest): boolean {
  return (["plan", "interval", "kind", "amount_minor", "currency"] as const).every((k) => held[k] === asked[k])
}

/**
 * awaiting_payment: not paid. confirming: Paystack has the money, the order is not made yet; ask again.
 * paid: order made, exact amount captured; the only state that may start a plan. refused: Paystack
 * charged another amount or currency; a person settles it. The last three follow a paid order.
 */
export type PlanPaymentStatus = "awaiting_payment" | "confirming" | "paid" | "refused" | "partially_refunded" | "refunded" | "cancelled"

export type MoneyFacts = {
  amountMinor: number
  order: { status?: string | null } | null
  capturedMinor: number
  refundedMinor: number
  /** What Paystack says about an unfinished payment, when it was asked. */
  paystack?: { paid: boolean; matches: boolean } | null
}

export function planPaymentStatus(f: MoneyFacts): PlanPaymentStatus {
  if (!f.order) {
    if (!f.paystack?.paid) return "awaiting_payment"
    return f.paystack.matches ? "confirming" : "refused"
  }
  if (f.refundedMinor > 0) return f.refundedMinor >= f.capturedMinor ? "refunded" : "partially_refunded"
  if (f.order.status === "canceled") return "cancelled"
  return f.capturedMinor === f.amountMinor ? "paid" : "confirming"
}

/** The signed message to Matlao: which invoice to read back, and nothing it could act on alone. */
export type PlanEvent = { id: string; topic: "plan.paid" | "plan.refunded" | "plan.cancelled"; occurred_at: string; invoice_id: string }
