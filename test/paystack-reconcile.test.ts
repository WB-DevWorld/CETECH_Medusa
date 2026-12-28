import { test } from "node:test"
import assert from "node:assert/strict"
import { CHANNELS } from "../src/scripts/ghana.ts"
import { BUILT_IN_SHOPS as SHOPS, paystackShops } from "../src/lib/launch-checks.ts"
import { decideAlerts, describeGap, factsByRef, findGaps, listSuccessful, shopOfChannel, sourceOf, storeSource, type GapState, type PaystackTx } from "../src/lib/paystack-reconcile.ts"

const NOW = Date.parse("2026-12-21T12:00:00Z")
const GRACE = 20 * 60_000
const ours = JSON.stringify({ session_id: "payses_1", source: "matlao-shop" })
const tx = (reference: string, paid_at: string, extra: Partial<PaystackTx> = {}): PaystackTx => ({ reference, status: "success", amount: 21500, currency: "GHS", paid_at, metadata: ours, ...extra })

test("only transactions this Medusa started count", () => {
  assert.equal(sourceOf({ metadata: ours }, SHOPS), "matlao-shop")
  assert.equal(sourceOf({ metadata: { source: "matlao-shop" } }, SHOPS), "matlao-shop")
  assert.equal(sourceOf({ metadata: { source: "woocommerce" } }, SHOPS), null)
  assert.equal(sourceOf({ metadata: "not json" }, SHOPS), null)
  assert.equal(sourceOf({}, SHOPS), null)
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
  const gaps = findGaps(txs, byRef, NOW, GRACE, SHOPS)
  assert.deepEqual(gaps.map((g) => [g.reference, g.kind]), [["ref_stuck", "no-order"], ["ref_orphan", "no-session"]])
  assert.equal(gaps[0].amount, 215)
  assert.match(describeGap(gaps[0]), /GHS 215\.00.*refused the charge/)
  assert.match(describeGap(gaps[1]), /no Medusa payment session/)
})

test("a CETECH payment without an order is reported, and named (CM-035)", () => {
  const paid = tx("ref_cetech", "2026-12-21T10:00:00Z", { metadata: JSON.stringify({ session_id: "payses_2", source: "cetech-shop" }) })
  const gaps = findGaps([paid], factsByRef([{ reference: "ref_cetech", session_id: "payses_2", cart_id: "cart_9", order_id: null }]), NOW, GRACE, SHOPS)
  assert.match(describeGap(gaps[0]), /^ref_cetech \(CETECH shop\): GHS 215\.00 .*cart_9 was not completed/)
  assert.match(decideAlerts(gaps, { open: new Map() }, NOW).messages[0], /^PAID WITHOUT ORDER \(1\)/)
})

test("every sales channel is a Paystack shop with a label the check knows (CM-035)", () => {
  assert.deepEqual(SHOPS.map((s) => s.channel), CHANNELS.map((c) => c.name))
  for (const s of SHOPS) assert.equal(sourceOf({ metadata: { source: s.source } }, SHOPS), s.source)
})

test("the shop comes from the sales channel; another channel is no shop (CM-035)", () => {
  assert.equal(shopOfChannel({ id: "sc_1", name: "Matlao shop" }, "sc_1", SHOPS), "matlao-shop")
  assert.equal(shopOfChannel({ id: "sc_1", name: "Matlao (renamed)" }, "sc_1", SHOPS), "matlao-shop")
  assert.equal(shopOfChannel({ id: "sc_2", name: "CETECH Next.js shop" }, "sc_1", SHOPS), "cetech-shop")
  assert.equal(shopOfChannel({ id: "sc_3", name: "Another brand" }, "sc_1", SHOPS), null)
  assert.equal(shopOfChannel(undefined, "sc_1", SHOPS), null)
})

test("a shop of PAYSTACK_SHOPS is found by its channel's id, whatever its name, and its payments are watched (CM-051)", () => {
  const shops = paystackShops({ PAYSTACK_SHOPS: JSON.stringify([{ channel: "sc_3", label: "acme-shop", return_url: "https://acme.example/return" }]) })
  assert.equal(shopOfChannel({ id: "sc_3", name: "Another brand" }, "sc_1", shops), "acme-shop")
  assert.equal(shopOfChannel({ id: "sc_3", name: "CETECH Next.js shop" }, "sc_3", shops), "acme-shop", "a rename or a new default in Admin can't move it to another shop's page")
  assert.equal(shopOfChannel({ id: "sc_2", name: "CETECH Next.js shop" }, "sc_1", shops), "cetech-shop")
  assert.equal(shopOfChannel({ id: "sc_1", name: "Matlao shop" }, "sc_1", shops), "matlao-shop")
  assert.equal(shopOfChannel({ id: "sc_4", name: "acme-shop" }, "sc_1", shops), null)
  const paid = [tx("ref_acme", "2026-12-21T10:00:00Z", { metadata: { source: "acme-shop" } })]
  assert.match(describeGap(findGaps(paid, new Map(), NOW, GRACE, shops)[0]), /^ref_acme \(acme-shop\): GHS 215\.00/)
  assert.deepEqual(findGaps(paid, new Map(), NOW, GRACE, SHOPS), [])
})

test("a store of the storefront platform is known by its label alone (CM-069)", () => {
  const paid = tx("ref_store", "2026-12-21T10:00:00Z", { metadata: { source: "store:ama-shop" } })
  assert.match(describeGap(findGaps([paid], new Map(), NOW, GRACE, SHOPS)[0]), /^ref_store \(Store ama-shop\): GHS 215\.00/)
  assert.equal(storeSource("ama-shop"), "store:ama-shop")
  for (const label of [undefined, "", "Ama shop", "a".repeat(61)]) assert.equal(storeSource(label), null)
  assert.equal(sourceOf({ metadata: { source: "store:" } }, SHOPS), null)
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
  const gap = findGaps([tx("ref_a", "2026-12-21T10:00:00Z")], new Map(), NOW, GRACE, SHOPS)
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
