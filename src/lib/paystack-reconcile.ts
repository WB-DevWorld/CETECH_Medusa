// MX-001: notices a successful Paystack payment that has no Medusa order.
// A customer can pay on Paystack's page and still end up without an order: the stock ran
// out before completion, the server failed, the charge check refused a different amount
// (matlaoRefused), or the shopper paid an old reference after the basket changed. Without
// this check the money sits in Paystack and nobody is told. The job src/jobs/paystack-reconcile.ts
// runs it every 15 minutes; `medusa exec ./src/scripts/paystack-reconcile.ts` runs it once.
// Pure parts only here (no Medusa imports), so the tests run them directly.

/**
 * The shops that take Paystack payments, by sales channel (CM-035). `source` is the label each
 * payment carries at Paystack. The provider and the check below read this one list, so a shop
 * whose payments can start is always a shop whose paid-without-order payments are reported.
 * A new shop is a line here, its return address in medusa-config.ts, and a test.
 */
export const PAYSTACK_SHOPS = [
  { source: "matlao-shop", channel: "Matlao shop", name: "Matlao shop" },
  { source: "cetech-shop", channel: "CETECH Next.js shop", name: "CETECH shop" },
] as const
export type ShopSource = (typeof PAYSTACK_SHOPS)[number]["source"]

/**
 * The shop a sales channel is, or null when it takes no Paystack payments. The store's default
 * channel is Matlao's (seed.ts), so Matlao keeps working if its channel is ever renamed.
 */
export function shopOfChannel(channel: { id: string; name: string } | null | undefined, defaultChannelId?: string | null): ShopSource | null {
  if (!channel) return null
  return PAYSTACK_SHOPS.find((s) => s.channel === channel.name)?.source ?? (channel.id === defaultChannelId ? "matlao-shop" : null)
}

/** A transaction as Paystack's GET /transaction lists it (only the fields used). */
export type PaystackTx = {
  reference?: unknown
  status?: unknown
  amount?: unknown
  currency?: unknown
  paid_at?: unknown
  created_at?: unknown
  metadata?: unknown
}

/** What Medusa knows about a Paystack reference (from payment_session.data.paystackTxRef). */
export type SessionFacts = { session_id: string; status?: string | null; cart_id?: string | null; order_id?: string | null; refused?: string | null }

export type Gap = {
  reference: string
  amount: number
  currency: string
  paidAt: string
  kind: "no-order" | "no-session"
  cartId?: string | null
  refused?: string | null
  /** What was paid for: a shop's basket, or a Matlao plan (CM-032). */
  source?: PaymentSource | null
}

export type PaymentSource = ShopSource | "matlao-plan"
const SOURCES: readonly string[] = [...PAYSTACK_SHOPS.map((s) => s.source), "matlao-plan"]

/** What a transaction started by this Medusa pays for (initiatePayment sets the source), or null for any other. */
export function sourceOf(tx: PaystackTx): PaymentSource | null {
  let meta = tx.metadata
  if (typeof meta === "string") {
    try { meta = JSON.parse(meta) } catch { return null }
  }
  const source = meta && typeof meta === "object" ? (meta as { source?: unknown }).source : null
  return typeof source === "string" && SOURCES.includes(source) ? (source as PaymentSource) : null
}

export const isOurs = (tx: PaystackTx): boolean => sourceOf(tx) !== null

/**
 * The successful transactions of ours, paid more than `graceMs` ago, that have no order.
 * The grace leaves time for the shopper to come back from Paystack and complete the cart.
 */
export function findGaps(txs: PaystackTx[], byRef: Map<string, SessionFacts>, now: number, graceMs: number): Gap[] {
  const gaps: Gap[] = []
  for (const tx of txs) {
    if (tx.status !== "success" || !isOurs(tx) || typeof tx.reference !== "string") continue
    const paidAt = String(tx.paid_at ?? tx.created_at ?? "")
    const paidMs = Date.parse(paidAt)
    if (!Number.isFinite(paidMs) || now - paidMs < graceMs) continue
    const facts = byRef.get(tx.reference)
    if (facts?.order_id) continue
    gaps.push({
      reference: tx.reference,
      amount: Number(tx.amount) / 100,
      currency: String(tx.currency ?? "").toUpperCase(),
      paidAt,
      kind: facts ? "no-order" : "no-session",
      cartId: facts?.cart_id ?? null,
      refused: facts?.refused ?? null,
      source: sourceOf(tx),
    })
  }
  return gaps
}

/** One line per gap: no email, name or phone, only what staff need to look it up. */
export function describeGap(g: Gap): string {
  const money = `${g.currency} ${g.amount.toFixed(2)}`
  const why = g.kind === "no-session"
    ? "no Medusa payment session has this reference (an old reference paid after the basket changed?)"
    : g.refused
      ? `Medusa refused the charge: ${g.refused}`
      : `the cart ${g.cartId ?? "(unknown)"} was not completed`
  const of = g.source === "matlao-plan" ? "Matlao plan" : PAYSTACK_SHOPS.find((s) => s.source === g.source)?.name
  return `${g.reference}${of ? ` (${of})` : ""}: ${money} paid ${g.paidAt}, no order; ${why}`
}

export type GapState = { open: Map<string, { since: number; lastSent: number }> }

const REPEAT_MS = 6 * 60 * 60_000

/**
 * What to alert now. A new gap alerts at once, an open one again every 6 hours, and a gap
 * that disappears (the order now exists, or the payment fell out of the look-back) says so once.
 */
export function decideAlerts(gaps: Gap[], state: GapState, now: number): { messages: string[]; state: GapState } {
  const open = new Map(state.open)
  const fresh: string[] = []
  const still: string[] = []
  const current = new Set(gaps.map((g) => g.reference))
  for (const g of gaps) {
    const known = open.get(g.reference)
    if (!known) {
      fresh.push(describeGap(g))
      open.set(g.reference, { since: now, lastSent: now })
    } else if (now - known.lastSent >= REPEAT_MS) {
      still.push(describeGap(g))
      open.set(g.reference, { ...known, lastSent: now })
    }
  }
  const closed: string[] = []
  for (const ref of [...open.keys()]) {
    if (!current.has(ref)) {
      closed.push(ref)
      open.delete(ref)
    }
  }
  const messages: string[] = []
  if (fresh.length) messages.push(`PAID WITHOUT ORDER (${fresh.length}): a customer paid on Paystack but has no order. Check each in the Paystack dashboard, then make the order or refund.\n${fresh.join("\n")}`)
  if (still.length) messages.push(`STILL PAID WITHOUT ORDER (${still.length}):\n${still.join("\n")}`)
  if (closed.length) messages.push(`RESOLVED: ${closed.join(", ")} now has an order or is older than the look-back.`)
  return { messages, state: { open } }
}

/** Paystack's list of successful transactions since `from`, all pages (bounded). */
export async function listSuccessful(secretKey: string, from: Date, fetchImpl: typeof fetch = fetch, maxPages = 20): Promise<PaystackTx[]> {
  const out: PaystackTx[] = []
  for (let page = 1; page <= maxPages; page++) {
    const url = `https://api.paystack.co/transaction?status=success&perPage=100&page=${page}&from=${encodeURIComponent(from.toISOString())}`
    const res = await fetchImpl(url, { headers: { authorization: `Bearer ${secretKey}` }, signal: AbortSignal.timeout(15_000) })
    if (!res.ok) throw new Error(`Paystack answered ${res.status} to the transaction list`)
    const body = (await res.json()) as { data?: PaystackTx[]; meta?: { pageCount?: number } }
    out.push(...(body.data ?? []))
    if (!body.data?.length || page >= Number(body.meta?.pageCount ?? 1)) break
  }
  return out
}

/** The SQL that maps Paystack references to Medusa's session, cart and order (read-only). */
export const SESSION_FACTS_SQL = `
select ps.data->>'paystackTxRef' as reference, ps.id as session_id, ps.status,
       ps.data->>'matlaoRefused' as refused,
       (select cpc.cart_id from cart_payment_collection cpc
         where cpc.payment_collection_id = ps.payment_collection_id and cpc.deleted_at is null limit 1) as cart_id,
       (select opc.order_id from order_payment_collection opc
         where opc.payment_collection_id = ps.payment_collection_id and opc.deleted_at is null limit 1) as order_id
  from payment_session ps
 where ps.data->>'paystackTxRef' = any(?::text[])`

export function factsByRef(rows: (SessionFacts & { reference: string })[]): Map<string, SessionFacts> {
  const map = new Map<string, SessionFacts>()
  for (const r of rows) {
    const prev = map.get(r.reference)
    if (!prev || (!prev.order_id && r.order_id)) map.set(r.reference, r)
  }
  return map
}
