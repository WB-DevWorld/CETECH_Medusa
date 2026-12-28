// Pure helpers for a shopper's own quantity prices (CM-052, issue 64); no Medusa imports, so tests run
// them directly. Medusa works out every amount (./quantity-prices-run.ts): these only say which amounts
// to ask about, and put the answers together.

export const MOST = 20

/** The products a question names, once each; null when it can't be answered. */
export function productsAsked(ids: unknown): string[] | null {
  if (typeof ids !== "string") return null
  const named = [...new Set(ids.split(",").map((id) => id.trim()).filter(Boolean))]
  return named.length && named.length <= MOST && named.every((id) => /^prod_[A-Za-z0-9]{1,60}$/.test(id)) ? named : null
}

type Limits = { min_quantity?: unknown; max_quantity?: unknown }
const isSet = (value: unknown) => value !== null && value !== undefined

/**
 * The amounts at which the price of one variant can change: 1, where a price begins and just after one
 * ends. Prices of anybody's list may be in here, because an amount where nothing changes is dropped by
 * `stepsOf`. Whole numbers only, as the shops sell (./order-rule.ts).
 */
export function amountsToAsk(prices: Limits[]): number[] {
  const amounts = new Set([1])
  for (const { min_quantity: min, max_quantity: max } of prices) {
    if (isSet(min)) amounts.add(Math.max(1, Math.ceil(Number(min))))
    if (isSet(max)) amounts.add(Math.max(1, Math.floor(Number(max)) + 1))
  }
  return [...amounts].sort((a, b) => a - b)
}

type Session = { status: string; payment?: { canceled_at?: unknown; captured_at?: unknown; amount?: unknown; refunds?: ({ amount?: unknown } | null)[] | null } | null }

/**
 * Whether a basket is paid, or being paid, so that Medusa refuses another payment and the basket must stay
 * as it is. Medusa's own rule (validate-payment-sessions-deletable in 2.24.3): a payment that was cancelled
 * or given back in full doesn't count, although its session still says "authorized" or "captured".
 */
export const isPaid = (sessions: (Session | null)[]): boolean => sessions.some((session) => {
  if (session?.status === "pending_authorization") return true
  if (!session || !["authorized", "captured"].includes(session.status)) return false
  const { canceled_at, captured_at, amount, refunds } = session.payment ?? {}
  if (canceled_at) return false
  return !captured_at || (refunds ?? []).reduce((sum, refund) => sum + Number(refund?.amount ?? 0), 0) < Number(amount)
})

export type Step = { min_quantity: number; max_quantity: number | null; amount: number }

/** The steps to show, from what one piece costs at each amount (null: not sold at it). */
export function stepsOf(charged: { quantity: number; amount: number | null }[]): Step[] {
  const steps: Step[] = []
  let last: number | null = null
  for (const { quantity, amount } of charged) {
    if (amount === last) continue
    if (last !== null) steps[steps.length - 1].max_quantity = quantity - 1
    if (amount !== null) steps.push({ min_quantity: quantity, max_quantity: null, amount })
    last = amount
  }
  return steps
}

export type PricedLine = {
  id: string
  variant_id?: string | null
  product_title?: string | null
  quantity: unknown
  unit_price: unknown
  is_tax_inclusive?: boolean | null
  is_custom_price?: boolean | null
}

/** Lines whose price Medusa looks up. A price that staff or Matlao's plans set by hand stays, so it is left out. */
export const lookedUp = <L extends PricedLine | null>(lines: L[]) =>
  lines.filter((l): l is L & PricedLine & { variant_id: string } => !!l?.variant_id && l.is_custom_price === false)

/** Whether a line costs something else now than when it was added. */
export const otherPrice = (line: PricedLine, now: { amount: number; tax_inclusive: boolean }) =>
  Number(line.unit_price) !== now.amount || !!line.is_tax_inclusive !== now.tax_inclusive
