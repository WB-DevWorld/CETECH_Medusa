import { test } from "node:test"
import assert from "node:assert/strict"
import { CHANNELS } from "../src/scripts/ghana.ts"
import { PAYSTACK_SHOPS, decideAlerts, describeGap, factsByRef, findGaps, isOurs, listSuccessful, shopOfChannel, sourceOf, type GapState, type PaystackTx } from "../src/lib/paystack-reconcile.ts"

const NOW = Date.parse("2026-12-21T12:00:00Z")
const GRACE = 20 * 60_000
const ours = JSON.stringify({ session_id: "payses_1", source: "matlao-shop" })
const tx = (reference: string, paid_at: string, extra: Partial<PaystackTx> = {}): PaystackTx => ({ reference, status: "success", amount: 21500, currency: "GHS", paid_at, metadata: ours, ...extra })

test("only transactions this Medusa started count", () => {
  assert.equal(isOurs({ metadata: ours }), true)
  assert.equal(isOurs({ metadata: { source: "matlao-shop" } }), true)
  assert.equal(isOurs({ metadata: { source: "woocommerce" } }), false)
  assert.equal(isOurs({ metadata: "not json" }), false)
  assert.equal(isOurs({}), false)
})

test("a paid transaction without an order is a gap; with an order, inside the grace, or not ours, it is not", () => {
  const txs = [
    tx("ref_ordered", "2026-12-21T10:00:00Z"),
    tx("ref_stuck", "2026-12-21T10:00:00Z"),
    tx("ref_orphan", "2026-12-21T09:00:00Z"),
    tx("ref_recent", "2026-12-21T11:50:00Z"),
    tx("ref_other", "2026-12-21T10:00:00Z", { metadata: { source: "woocommerce" } }),
    tx("ref_failed", "2026-12-21T10:00:00Z", { status: "failed" }),
  ]
  const byRef = factsByRef([
    { reference: "ref_ordered", session_id: "s1", cart_id: "cart_1", order_id: "order_1" },
    { reference: "ref_stuck", session_id: "s2", cart_id: "cart_2", order_id: null, refused: "Paystack charged 100, expected 21500" },
  ])
  const gaps = findGaps(txs, byRef, NOW, GRACE)
  assert.deepEqual(gaps.map((g) => [g.reference, g.kind]), [["ref_stuck", "no-order"], ["ref_orphan", "no-session"]])
  assert.equal(gaps[0].amount, 215)
  assert.match(describeGap(gaps[0]), /GHS 215\.00.*refused the charge/)
  assert.match(describeGap(gaps[1]), /no Medusa payment session/)
})

test("a CETECH payment without an order is reported, and named (CM-035)", () => {
  const paid = tx("ref_cetech", "2026-12-21T10:00:00Z", { metadata: JSON.stringify({ session_id: "payses_2", source: "cetech-shop" }) })
  const gaps = findGaps([paid], factsByRef([{ reference: "ref_cetech", session_id: "payses_2", cart_id: "cart_9", order_id: null }]), NOW, GRACE)
  assert.match(describeGap(gaps[0]), /^ref_cetech \(CETECH shop\): GHS 215\.00 .*cart_9 was not completed/)
  assert.match(decideAlerts(gaps, { open: new Map() }, NOW).messages[0], /^PAID WITHOUT ORDER \(1\)/)
})

test("every sales channel is a Paystack shop with a label the check knows (CM-035)", () => {
  assert.deepEqual(PAYSTACK_SHOPS.map((s) => s.channel), CHANNELS.map((c) => c.name))
  for (const s of PAYSTACK_SHOPS) assert.equal(sourceOf({ metadata: { source: s.source } }), s.source)
})

test("the shop comes from the sales channel; another channel is no shop (CM-035)", () => {
  assert.equal(shopOfChannel({ id: "sc_1", name: "Matlao shop" }, "sc_1"), "matlao-shop")
  assert.equal(shopOfChannel({ id: "sc_1", name: "Matlao (renamed)" }, "sc_1"), "matlao-shop")
  assert.equal(shopOfChannel({ id: "sc_2", name: "CETECH Next.js shop" }, "sc_1"), "cetech-shop")
  assert.equal(shopOfChannel({ id: "sc_3", name: "Another brand" }, "sc_1"), null)
  assert.equal(shopOfChannel(undefined, "sc_1"), null)
})

test("a reference with two sessions counts as ordered when either has the order", () => {
  const map = factsByRef([
    { reference: "r", session_id: "a", order_id: null },
    { reference: "r", session_id: "b", order_id: "order_9" },
    { reference: "r", session_id: "c", order_id: null },
  ])
  assert.equal(map.get("r")?.order_id, "order_9")
})

test("alerts: new at once, repeated after 6 hours, resolved once", () => {
  const gap = findGaps([tx("ref_a", "2026-12-21T10:00:00Z")], new Map(), NOW, GRACE)
  let state: GapState = { open: new Map() }
  let r = decideAlerts(gap, state, NOW)
  assert.equal(r.messages.length, 1)
  assert.match(r.messages[0], /^PAID WITHOUT ORDER \(1\)/)
  state = r.state
  r = decideAlerts(gap, state, NOW + 60 * 60_000)
  assert.equal(r.messages.length, 0)
  r = decideAlerts(gap, r.state, NOW + 6 * 60 * 60_000)
  assert.match(r.messages[0], /^STILL PAID WITHOUT ORDER/)
  r = decideAlerts([], r.state, NOW + 7 * 60 * 60_000)
  assert.deepEqual(r.messages, ["RESOLVED: ref_a now has an order or is older than the look-back."])
  assert.equal(r.state.open.size, 0)
})

test("Paystack list: pages are followed and errors are not hidden", async () => {
  const calls: string[] = []
  const fake = (async (url: string, init: { headers: Record<string, string> }) => {
    calls.push(url)
    assert.equal(init.headers.authorization, "Bearer sk_test_x")
    const page = Number(new URL(url).searchParams.get("page"))
    return { ok: true, json: async () => ({ data: [{ reference: `r${page}` }], meta: { pageCount: 2 } }) }
  }) as unknown as typeof fetch
  const txs = await listSuccessful("sk_test_x", new Date(NOW), fake)
  assert.deepEqual(txs.map((t) => t.reference), ["r1", "r2"])
  assert.match(calls[0], /status=success/)
  const failing = (async () => ({ ok: false, status: 401 })) as unknown as typeof fetch
  await assert.rejects(listSuccessful("sk_test_x", new Date(NOW), failing), /401/)
})
