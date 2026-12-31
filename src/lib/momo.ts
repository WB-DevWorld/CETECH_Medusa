// Manual Mobile Money (owner, 23 Dec 2026, CM-033): the shopper sends the money from their own
// phone to the shop's MoMo account, then gives the transaction ID and a screenshot. The order is
// placed at once (so its stock is held) but its payment is only authorised; staff confirm it
// (capture) or reject it (the order is cancelled). An order whose proof does not arrive in time
// is cancelled by the momo-expire job, which frees the stock.
// This file needs no Medusa, so the tests can run it directly.

export const MOMO_PROVIDER_ID = "pp_momo_momo"
export const HOLD_MINUTES = 15
export const EXTEND_MINUTES = 15
/** The one extension is offered when this many minutes or fewer are left. */
export const EXTEND_WHEN_LEFT_MINUTES = 5
export const MAX_PROOF_BYTES = 3 * 1024 * 1024

/** How many pieces of one product a MoMo order may hold before its money is checked (CM-045). */
export const MAX_PIECES = 10

export type MomoStatus = "awaiting_payment" | "submitted" | "confirmed" | "rejected" | "expired"
export type MomoRecord = {
  id: string
  order_id: string
  status: MomoStatus
  expires_at: Date | string
  extended: boolean
  transaction_id?: string | null
  submitted_at?: Date | string | null
  decided_at?: Date | string | null
  decided_by?: string | null
  reason?: string | null
}

const ms = (d: Date | string) => new Date(d).getTime()

export function holdEnds(placedAt: Date | string, minutes = HOLD_MINUTES): Date {
  return new Date(ms(placedAt) + minutes * 60_000)
}

/** Whether the shopper may still send proof: waiting, and the hold has not run out. */
export function open(record: MomoRecord, now = Date.now()): boolean {
  return record.status === "awaiting_payment" && ms(record.expires_at) > now
}

/** The one extension: only while waiting, not used yet, and 5 minutes or fewer left. */
export function canExtend(record: MomoRecord, now = Date.now()): boolean {
  if (!open(record, now) || record.extended) return false
  return ms(record.expires_at) - now <= EXTEND_WHEN_LEFT_MINUTES * 60_000
}

export function extendedEnd(record: MomoRecord): Date {
  return new Date(ms(record.expires_at) + EXTEND_MINUTES * 60_000)
}

/** Held orders whose time ran out without proof. Submitted ones wait for staff, never expire. */
export function isExpired(record: MomoRecord, now = Date.now()): boolean {
  return record.status === "awaiting_payment" && ms(record.expires_at) <= now
}

/** Who decided, when the shopper cancelled the order themselves (CM-073). Kept as `rejected`, which every shop already knows. */
export const BY_SHOPPER = "shopper"
export const CANCELLED_BY_SHOPPER = "The customer cancelled this order before paying."

/** Who decided, when the time ran out (the momo-expire job). */
export const BY_TIME = "momo-expire"

export type CancelledBy = "shopper" | "shop" | "time"

/** Who ended the order, for a shop that treats a customer's own cancel differently from a refusal. Null while it is not cancelled. */
export function cancelledBy(record: MomoRecord): CancelledBy | null {
  if (record.status === "expired" || (record.status === "rejected" && record.decided_by === BY_TIME)) return "time"
  if (record.status !== "rejected") return null
  return record.decided_by === BY_SHOPPER ? "shopper" : "shop"
}

/** The shopper may cancel until they send proof; from then on staff may be looking for the money. */
export function canCancel(record: MomoRecord): boolean {
  return record.status === "awaiting_payment"
}

/** Why the shopper can't cancel, and what they can do instead. */
export function whyNotCancel(record: MomoRecord, paid: boolean): string {
  if (paid || record.status === "confirmed") return "This order is paid, so it can't be cancelled here. Contact us if you no longer want it."
  if (record.status === "submitted") return "You have sent your payment for our check, so this order can't be cancelled here. Contact us with the transaction ID if you no longer want it."
  return "This order is already cancelled. If you sent money for it, contact us with the transaction ID."
}

export type Shopper = { email?: string | null; phone?: string | null }

/** The same person: the same email, or the same phone however it is written (024..., +233 24...). */
export function sameShopper(a: Shopper, b: Shopper): boolean {
  const email = (s: Shopper) => s.email?.trim().toLowerCase() || null
  const phone = (s: Shopper) => {
    const digits = (s.phone ?? "").replace(/\D/g, "")
    return digits.length >= 9 ? digits.slice(-9) : null
  }
  return (!!email(a) && email(a) === email(b)) || (!!phone(a) && phone(a) === phone(b))
}

/**
 * Why a basket can't be paid by MoMo, in words for the shopper, or null (CM-045). A MoMo order holds
 * its goods before any money is checked, so it is kept small, and one at a time for each person. An
 * order whose proof was sent counts until staff have decided.
 */
export function momoRefusal(lines: { variant_id?: string | null; quantity: number }[], shopper: Shopper, unpaid: Shopper[]): string | null {
  const pieces = new Map<string, number>()
  for (const line of lines) if (line.variant_id) pieces.set(line.variant_id, (pieces.get(line.variant_id) ?? 0) + Number(line.quantity))
  if ([...pieces.values()].some((n) => n > MAX_PIECES)) {
    return `An order paid by Mobile Money can have at most ${MAX_PIECES} pieces of one product. Lower the number, or choose another way to pay.`
  }
  if (unpaid.some((other) => sameShopper(shopper, other))) {
    return "You already have a Mobile Money order that is waiting for its payment or for our check. Finish that one first, or choose another way to pay."
  }
  return null
}

/** A MoMo transaction ID as networks print them: letters, digits, dots and dashes, 6 to 40. */
export function cleanTransactionId(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const id = raw.trim().replace(/\s+/g, "")
  return /^[A-Za-z0-9.\-]{6,40}$/.test(id) ? id.toUpperCase() : null
}

export type SameId = { id: string; order_id: string; status: string; transaction_id?: string | null; confirmed_transaction_id?: string | null }
export type SharedId = { id: string; order: string; status: string; cancelled: boolean; used: boolean }

/**
 * The other orders that gave the same transaction ID, for staff to compare (CM-050). Two unpaid orders
 * may both give it, because only the MoMo account's statement shows whose money it is. `used` is an
 * order that was confirmed with it: no other order can be. An order cancelled since doesn't count as
 * used, and one that was never confirmed doesn't count at all once it is cancelled.
 */
export function sharedId(record: { id: string; transaction_id?: string | null }, same: SameId[], orders: Map<string, { display_id: number | null; status: string; payments?: { provider_id: string; captured_at: string | null }[] }>): SharedId[] {
  if (!record.transaction_id) return []
  return same
    .filter((r) => r.id !== record.id && r.transaction_id === record.transaction_id && (r.status === "submitted" || r.status === "confirmed"))
    .map((r) => {
      const order = orders.get(r.order_id)
      const cancelled = !order || order.status === "canceled"
      // Staff can also press Medusa's own "Capture payment" on the order: that is confirmed too.
      const captured = !!order?.payments?.some((p) => p.provider_id === MOMO_PROVIDER_ID && p.captured_at)
      const confirmed = captured || r.status === "confirmed" || !!r.confirmed_transaction_id
      return { id: r.id, order: String(order?.display_id ?? r.order_id), status: confirmed ? "confirmed" : r.status, cancelled, used: confirmed && !cancelled }
    })
    .filter((o) => !o.cancelled || o.status === "confirmed")
}

const SIGNATURES: { type: string; test: (b: Uint8Array) => boolean }[] = [
  { type: "image/png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { type: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/webp", test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 },
]

export type Proof = { ok: true; type: string; base64: string; bytes: number } | { ok: false; message: string }

/**
 * The screenshot, sent as a data URL (data:image/png;base64,...) or bare base64. Only PNG, JPEG
 * or WebP, up to 3 MB; the type is read from the file's first bytes, not from what was claimed.
 */
export function readProof(raw: unknown): Proof {
  if (typeof raw !== "string" || !raw.trim()) return { ok: false, message: "Add a screenshot of the payment." }
  const base64 = raw.trim().replace(/^data:[^;,]+;base64,/, "").replace(/\s+/g, "")
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return { ok: false, message: "The screenshot could not be read. Please choose the picture again." }
  const bytes = Buffer.from(base64, "base64")
  if (bytes.length > MAX_PROOF_BYTES) return { ok: false, message: "The screenshot is larger than 3 MB. Please send a smaller picture." }
  const kind = SIGNATURES.find((s) => s.test(bytes))
  if (!kind) return { ok: false, message: "The screenshot must be a PNG, JPEG or WebP picture." }
  return { ok: true, type: kind.type, base64, bytes: bytes.length }
}

export type Account = { name: string; number: string; network: string; hours: string }

export function accountFrom(env: Record<string, string | undefined>): Account | null {
  const number = env.MOMO_ACCOUNT_NUMBER?.trim()
  const name = env.MOMO_ACCOUNT_NAME?.trim()
  if (!number || !name) return null
  return {
    name,
    number,
    network: env.MOMO_NETWORK?.trim() || "MTN Mobile Money",
    hours: env.MOMO_CHECK_HOURS?.trim() || "We check payments from 8:30 am to 5:00 pm, Monday to Saturday.",
  }
}

/** How long a screenshot is kept once its order is closed (CM-039, the owner, 24 Dec 2026). */
export const PROOF_KEEP_DAYS = 90

export type ClosingFacts = { status: string; canceled_at?: string | Date | null; updated_at?: string | Date | null; paid?: number; refunds?: { amount: number; created_at: string | Date }[] }

/**
 * When the order was closed: completed, cancelled or fully refunded, and nothing changed since. Null while
 * it is open, however old: its screenshot stays. An order that no longer exists closed with staff's decision.
 */
export function closedAt(record: { status: string; decided_at?: string | Date | null }, order: ClosingFacts | null): Date | null {
  if (!record.decided_at || record.status === "awaiting_payment" || record.status === "submitted") return null
  const refunds = order?.refunds ?? []
  const refunded = !!order?.paid && refunds.reduce((sum, r) => sum + r.amount, 0) >= order.paid - 0.005
  if (order && !["completed", "canceled", "archived"].includes(order.status) && !refunded) return null
  const times = [record.decided_at, order?.canceled_at, order?.updated_at, ...refunds.map((r) => r.created_at)]
  return new Date(Math.max(...times.filter(Boolean).map((t) => new Date(t as string | Date).getTime())))
}

export function proofIsOld(closed: Date | null, now = Date.now()): boolean {
  return !!closed && now - closed.getTime() >= PROOF_KEEP_DAYS * 24 * 60 * 60_000
}

/** For a customer whose order staff cancelled before it was paid. */
export const CANCELLED_BY_SHOP = "The shop cancelled this order."

/** For a customer who cancelled their own order (CM-073). */
export const CANCELLED_AS_ASKED = "You cancelled this order. If you already sent money for it, contact us with the transaction ID."

/** For a customer whose order was cancelled after the payment was confirmed (CM-068). */
export const CANCELLED_AFTER_PAYMENT = "The shop cancelled this order, and pays your money back. If it has not arrived within 2 working days, contact us with the transaction ID."

/** The order's own facts on its payment page: how much, and the number and time to name it by. */
export type Ordered = { total: number; display_id: number | null; created_at: string }

/** What the shop shows. Never the screenshot, and the transaction ID only once sent. */
export function view(record: MomoRecord, account: Account | null, order: Ordered, closed: string[] = [], now = Date.now()) {
  const left = Math.max(0, Math.round((ms(record.expires_at) - now) / 1000))
  return {
    order_id: record.order_id,
    order_number: order.display_id,
    placed_at: order.created_at,
    decided_at: record.decided_at ? new Date(record.decided_at).toISOString() : null,
    status: record.status,
    amount: order.total,
    currency_code: "ghs",
    expires_at: new Date(record.expires_at).toISOString(),
    seconds_left: record.status === "awaiting_payment" ? left : 0,
    can_extend: canExtend(record, now),
    can_cancel: canCancel(record),
    cancelled_by: cancelledBy(record),
    extended: record.extended,
    transaction_id: record.status === "awaiting_payment" ? null : record.transaction_id ?? null,
    // The words about a customer's own cancel are for staff.
    reason: record.status === "rejected" && record.decided_by !== BY_SHOPPER ? record.reason ?? null : null,
    account: account ? { name: account.name, number: account.number, network: account.network } : null,
    check_hours: account?.hours ?? null,
    message: record.status === "rejected" && record.decided_by === BY_SHOPPER ? CANCELLED_AS_ASKED
      : record.status === "rejected" && record.reason === CANCELLED_BY_SHOP ? `${CANCELLED_BY_SHOP} If you already sent money for it, contact us with the transaction ID.`
      : messageFor(record.status, account, record.submitted_at ? new Date(record.submitted_at) : new Date(now), closed, new Date(now)),
  }
}

// The owner's checking hours (23 Dec): 8:30 am to 5:00 pm, Monday to Saturday, Ghana time (UTC).
// A proof sent by 4:00 pm on a checking day is promised within 1 hour; any later, or outside the
// hours, by 9:30 am on the next checking day. A day without delivery (CM-048) counts as one without
// checks, so nobody is promised an answer on a holiday.
const OPEN_MIN = 8 * 60 + 30
const LAST_PROMISE_MIN = 16 * 60
const DAY_MS = 86_400_000
const dateOf = (time: Date | number) => new Date(time).toISOString().slice(0, 10)

/** When a proof sent at `sent` will have been checked, in words for somebody who reads them at `now`. */
export function confirmBy(sent: Date, closed: string[] = [], now: Date = sent): string {
  const minute = sent.getUTCHours() * 60 + sent.getUTCMinutes()
  const checks = (time: number) => new Date(time).getUTCDay() !== 0 && !closed.includes(dateOf(time))
  if (checks(sent.getTime()) && minute >= OPEN_MIN && minute < LAST_PROMISE_MIN) return "Please check again within 1 hour."
  let day = sent.getTime()
  if (!checks(day) || minute >= OPEN_MIN) do day += DAY_MS; while (!checks(day))
  const ahead = Math.round((Date.parse(dateOf(day)) - Date.parse(dateOf(now))) / DAY_MS)
  const named = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(day).replace(",", "")
  return `We will check it by 9:30 am ${ahead <= 0 ? "today" : ahead === 1 ? "tomorrow" : `on ${named}`}.`
}

/** The delivery clock starts when staff confirm the payment, which customers must know before they send money. */
const COUNTS_FROM = "Same-day and next-day delivery count from when we confirm your payment, not from when you order."

export function messageFor(status: MomoStatus, account: Account | null, sent: Date = new Date(), closed: string[] = [], now: Date = sent): string {
  switch (status) {
    case "awaiting_payment": return `Send the amount to ${account ? `${account.name}, ${account.number}` : "the shop's MoMo account"}, then enter the transaction ID and add a screenshot. ${COUNTS_FROM}`
    case "submitted": return `Thank you. Your payment has been sent for confirmation. ${confirmBy(sent, closed, now)} ${account?.hours ? `${account.hours} ` : ""}${COUNTS_FROM}`
    case "confirmed": return "Your payment is confirmed. We are preparing your order."
    case "rejected": return "We could not confirm this payment, so the order was cancelled. If money left your wallet, contact us with the transaction ID."
    case "expired": return "The time to pay ran out, so the order was cancelled and the items went back on sale. If you already sent money, contact us with the transaction ID."
  }
}
