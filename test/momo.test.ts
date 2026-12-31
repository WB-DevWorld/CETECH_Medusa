import { test } from "node:test"
import assert from "node:assert/strict"
import { accountFrom, BY_SHOPPER, canCancel, CANCELLED_BY_SHOP, cancelledBy, canExtend, closedAt, confirmBy, cleanTransactionId, extendedEnd, holdEnds, isExpired, MAX_PIECES, momoRefusal, open, proofIsOld, readProof, sameShopper, sharedId, view, whyNotCancel, type MomoRecord } from "../src/lib/momo.ts"

const T0 = Date.parse("2026-12-24T10:00:00Z")
const rec = (over: Partial<MomoRecord> = {}): MomoRecord => ({ id: "momo_1", order_id: "order_1", status: "awaiting_payment", expires_at: holdEnds(new Date(T0)), extended: false, ...over })
const ORDER = { total: 330, display_id: 12, created_at: new Date(T0).toISOString() }
const min = (n: number) => T0 + n * 60_000

test("momo: the hold is 15 minutes from the order", () => {
  assert.equal(holdEnds(new Date(T0)).toISOString(), "2026-12-24T10:15:00.000Z")
  assert.equal(open(rec(), min(14)), true)
  assert.equal(open(rec(), min(15)), false)
  assert.equal(isExpired(rec(), min(15)), true)
})

test("momo: one extension of 15 minutes, only with 5 minutes or fewer left", () => {
  assert.equal(canExtend(rec(), min(9)), false, "too early")
  assert.equal(canExtend(rec(), min(10)), true)
  assert.equal(extendedEnd(rec()).toISOString(), "2026-12-24T10:30:00.000Z")
  assert.equal(canExtend(rec({ extended: true, expires_at: new Date(min(30)) }), min(26)), false, "only once")
  assert.equal(canExtend(rec(), min(16)), false, "not after the hold ran out")
})

test("momo: a payment sent for confirmation never expires; staff decide", () => {
  assert.equal(isExpired(rec({ status: "submitted" }), min(120)), false)
  assert.equal(open(rec({ status: "submitted" }), min(1)), false, "proof cannot be sent twice")
})

test("momo: transaction IDs are cleaned and checked", () => {
  assert.equal(cleanTransactionId(" 5583 1234 9012 "), "558312349012")
  assert.equal(cleanTransactionId("ab12cd.34-5"), "AB12CD.34-5")
  assert.equal(cleanTransactionId("12345"), null, "too short")
  assert.equal(cleanTransactionId("<script>"), null)
  assert.equal(cleanTransactionId(42), null)
})

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)])
test("momo: the screenshot must be a real PNG, JPEG or WebP up to 3 MB", () => {
  const ok = readProof(`data:image/png;base64,${png.toString("base64")}`)
  assert.equal(ok.ok && ok.type, "image/png")
  const jpeg = readProof(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64"))
  assert.equal(jpeg.ok && jpeg.type, "image/jpeg")
  assert.equal(readProof(`data:image/png;base64,${Buffer.from("<svg onload=x>").toString("base64")}`).ok, false, "type comes from the bytes, not the label")
  assert.equal(readProof(Buffer.concat([png, Buffer.alloc(3 * 1024 * 1024)]).toString("base64")).ok, false, "too large")
  assert.equal(readProof("").ok, false)
  assert.equal(readProof("not base64 !!").ok, false)
})

test("momo: the shop sees the account, time left and status, never the screenshot", () => {
  const account = accountFrom({ MOMO_ACCOUNT_NAME: "Shop Ltd", MOMO_ACCOUNT_NUMBER: "0200000000" })
  assert.equal(accountFrom({ MOMO_ACCOUNT_NAME: "Shop Ltd" }), null, "no number, no MoMo")
  const v = view(rec(), account, ORDER, [], min(11))
  assert.equal(v.seconds_left, 240)
  assert.equal(v.can_extend, true)
  assert.deepEqual(v.account, { name: "Shop Ltd", number: "0200000000", network: "MTN Mobile Money" })
  assert.equal("proof" in v, false)
  const sent = view(rec({ status: "submitted", transaction_id: "ABC123456" }), account, ORDER, [], min(12))
  assert.equal(sent.seconds_left, 0)
  assert.equal(sent.transaction_id, "ABC123456")
  assert.match(sent.message, /check again within 1 hour|by 9:30 am/)
  assert.match(view(rec({ status: "rejected", reason: "Not received" }), account, ORDER).reason ?? "", /Not received/)
})

test("the promise follows the checking hours, 8:30 am to 5:00 pm, Monday to Saturday", () => {
  const at = (iso: string) => confirmBy(new Date(iso))
  assert.equal(at("2026-12-23T10:00:00Z"), "Please check again within 1 hour.") // Wednesday morning
  assert.equal(at("2026-12-23T15:59:00Z"), "Please check again within 1 hour.")
  assert.equal(at("2026-12-23T16:00:00Z"), "We will check it by 9:30 am tomorrow.")
  assert.equal(at("2026-12-23T07:00:00Z"), "We will check it by 9:30 am today.")
  assert.equal(at("2026-12-26T17:30:00Z"), "We will check it by 9:30 am on Monday 28 December.") // Saturday evening
  assert.equal(at("2026-12-27T12:00:00Z"), "We will check it by 9:30 am tomorrow.") // Sunday
})

test("momo: no check is promised on a day without delivery, and the words fit the day they are read", () => {
  const at = (sent: string, now = sent) => confirmBy(new Date(sent), ["2027-01-01"], new Date(now))
  assert.equal(at("2026-12-31T18:00:00Z"), "We will check it by 9:30 am on Saturday 2 January.")
  assert.equal(at("2027-01-01T10:00:00Z"), "We will check it by 9:30 am tomorrow.")
  assert.equal(at("2026-12-31T18:00:00Z", "2027-01-01T08:00:00Z"), "We will check it by 9:30 am tomorrow.", "read the next day")
  assert.equal(at("2026-12-31T18:00:00Z", "2027-01-02T08:00:00Z"), "We will check it by 9:30 am today.")
})

test("momo: customers read that delivery counts from the confirmation, before they send money and after", () => {
  const account = accountFrom({ MOMO_ACCOUNT_NAME: "Shop", MOMO_ACCOUNT_NUMBER: "0200000000" })
  for (const status of ["awaiting_payment", "submitted"] as const) assert.match(view(rec({ status }), account, ORDER).message, /count from when we confirm your payment/, status)
  assert.doesNotMatch(view(rec({ status: "confirmed" }), account, ORDER).message, /count from/)
})

test("momo: an order holds a few pieces, and each person has one unpaid order (CM-045)", () => {
  const me = { email: "Ama@example.test", phone: "+233 24 123 4567" }
  const line = (variant_id: string, quantity: number) => ({ variant_id, quantity })
  assert.equal(momoRefusal([line("a", MAX_PIECES), line("b", MAX_PIECES)], me, []), null, "the limit is per product")
  assert.match(momoRefusal([line("a", 6), line("a", 5)], me, []) ?? "", /at most 10 pieces/, "two lines of one product count together")
  assert.match(momoRefusal([line("a", 1)], me, [{ email: "ama@example.test " }]) ?? "", /already have a Mobile Money order/)
  assert.match(momoRefusal([line("a", 1)], me, [{ email: "other@example.test", phone: "0241234567" }]) ?? "", /already have/, "the same phone, written another way")
  assert.equal(momoRefusal([line("a", 1)], me, [{ email: "other@example.test", phone: "0241234568" }]), null)
  assert.equal(sameShopper({ email: null, phone: null }, { email: null, phone: "" }), false, "nothing known is nobody")
  assert.equal(sameShopper({ phone: "123" }, { phone: "123" }), false, "too short to be a phone")
})

test("momo: a screenshot goes 90 days after its order closed, never while the order is open (CM-039)", () => {
  const day = (n: number) => new Date(T0 + n * 24 * 60 * 60_000)
  const decided = { status: "confirmed", decided_at: day(0) }
  assert.equal(closedAt(decided, { status: "pending", updated_at: day(0) }), null, "an open order keeps it")
  assert.equal(proofIsOld(null, day(1000).getTime()), false)
  assert.equal(closedAt({ status: "submitted", decided_at: null }, { status: "completed", updated_at: day(1) }), null, "not decided yet")
  const done = closedAt(decided, { status: "completed", updated_at: day(5) })
  assert.deepEqual(done, day(5))
  assert.equal(proofIsOld(done, day(94).getTime()), false)
  assert.equal(proofIsOld(done, day(95).getTime()), true)
  assert.deepEqual(closedAt({ status: "rejected", decided_at: day(2) }, { status: "canceled", canceled_at: day(2), updated_at: day(2) }), day(2))
  assert.deepEqual(closedAt(decided, { status: "completed", updated_at: day(5), paid: 100, refunds: [{ amount: 10, created_at: day(20) }] }), day(20), "a later refund counts from the refund")
  assert.equal(closedAt(decided, { status: "pending", updated_at: day(3), paid: 100, refunds: [{ amount: 10, created_at: day(3) }] }), null, "partly refunded is still open")
  assert.deepEqual(closedAt(decided, { status: "pending", updated_at: day(3), paid: 100, refunds: [{ amount: 100, created_at: day(3) }] }), day(3))
  assert.deepEqual(closedAt(decided, null), day(0), "the order is gone")
})

test("momo: staff see the other orders with the same transaction ID, and one order can use it (CM-050)", () => {
  const row = (id: string, status: string, over = {}) => ({ id, order_id: `order_${id}`, status, transaction_id: "ABC123", ...over })
  const orders = new Map([["order_a", { display_id: 1, status: "pending" }], ["order_b", { display_id: 2, status: "pending" }], ["order_c", { display_id: 3, status: "canceled" }]])
  const seen = (...rows: ReturnType<typeof row>[]) => sharedId(row("a", "submitted"), [row("a", "submitted"), ...rows], orders).map((o) => [o.order, o.status, o.cancelled, o.used])
  assert.deepEqual(seen(), [], "never the payment itself")
  assert.deepEqual(seen(row("b", "submitted")), [["2", "submitted", false, false]], "two may wait with one ID")
  assert.deepEqual(seen(row("b", "confirmed")), [["2", "confirmed", false, true]], "a confirmed order has used it")
  assert.deepEqual(seen(row("b", "submitted", { confirmed_transaction_id: "ABC123" })), [["2", "confirmed", false, true]], "also while it is being confirmed")
  const paid = (over: object) => sharedId(row("a", "submitted"), [row("d", "submitted")], new Map([["order_d", { display_id: 4, status: "pending", payments: [{ provider_id: "pp_momo_momo", captured_at: "2026-12-25T10:00:00Z", ...over }] }]]))[0]
  assert.deepEqual([paid({}).status, paid({}).used], ["confirmed", true], "captured with Medusa's own button is confirmed too")
  assert.equal(paid({ captured_at: null }).used, false)
  assert.equal(paid({ provider_id: "pp_system_default" }).used, false, "only the MoMo payment counts")
  assert.deepEqual(seen(row("c", "submitted"), row("b", "rejected"), row("b", "expired"), row("b", "submitted", { transaction_id: "XYZ999" })), [], "cancelled, rejected, expired and other IDs don't count")
  assert.deepEqual(seen(row("c", "confirmed")), [["3", "confirmed", true, false]], "an order cancelled after it was confirmed is shown, and the ID is free")
  assert.deepEqual(sharedId({ id: "x", transaction_id: null }, [row("b", "confirmed", { transaction_id: null })], orders), [], "no ID is never the same ID")
})

test("momo: the shopper may cancel until they send proof, and otherwise reads why not and what to do (CM-073)", () => {
  assert.equal(canCancel(rec()), true)
  for (const status of ["submitted", "confirmed", "rejected", "expired"] as const) {
    assert.equal(canCancel(rec({ status })), false, status)
    assert.match(whyNotCancel(rec({ status }), false), /ontact us/, status)
  }
  assert.match(whyNotCancel(rec(), true), /is paid/, "captured on the order itself, while the record still waits")
  assert.equal(view(rec(), null, ORDER).can_cancel, true)
  assert.match(view(rec({ status: "rejected", decided_by: BY_SHOPPER }), null, ORDER).message, /^You cancelled this order/)
  assert.match(view(rec({ status: "rejected", decided_by: "user_1", reason: CANCELLED_BY_SHOP }), null, ORDER).message, /^The shop cancelled this order/)
  assert.match(view(rec({ status: "rejected", decided_by: "user_1", reason: "Not received" }), null, ORDER).message, /could not confirm/)
})

test("momo: the payment page gets the order's number and times (CM-073)", () => {
  const v = view(rec({ status: "confirmed", decided_at: new Date(min(5)) }), null, ORDER)
  assert.deepEqual([v.order_number, v.placed_at, v.decided_at, v.amount], [12, "2026-12-24T10:00:00.000Z", "2026-12-24T10:05:00.000Z", 330])
  assert.equal(view(rec(), null, ORDER).decided_at, null)
})

test("momo: a shop can tell who cancelled (CM-073)", () => {
  const by = (status: MomoRecord["status"], decided_by: string | null = null) => cancelledBy(rec({ status, decided_by }))
  assert.deepEqual([by("rejected", BY_SHOPPER), by("rejected", "user_1"), by("rejected"), by("expired", "momo-expire")], ["shopper", "shop", "shop", "time"])
  assert.equal(by("rejected", "momo-expire"), "time", "read while the order is being cancelled")
  for (const status of ["awaiting_payment", "submitted", "confirmed"] as const) assert.equal(by(status, "user_1"), null, status)
  assert.equal(view(rec({ status: "rejected", decided_by: BY_SHOPPER }), null, ORDER).cancelled_by, "shopper")
  assert.equal(view(rec({ status: "rejected", decided_by: BY_SHOPPER, reason: "The customer cancelled" }), null, ORDER).reason, null, "words for staff stay with staff")
})
