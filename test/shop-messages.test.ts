import { test } from "node:test"
import assert from "node:assert/strict"
import { mayImprove, sendOnce } from "../src/lib/bridge-webhook.ts"
import { launchCheck, SHOP_TOPICS, shopTopics } from "../src/lib/launch-checks.ts"
import { messageId, readyToCollect, refundOf, SHOP_EVENTS, trackingOf } from "../src/lib/shop-messages.ts"

test("nothing but order.placed is sent until the shop's messages are named, and a wrong name stops the server", () => {
  assert.deepEqual(shopTopics({}), [])
  assert.deepEqual(shopTopics({ CETECH_ORDER_WEBHOOK_TOPICS: " order.sent, order.paid ," }), ["order.paid", "order.sent"])
  assert.deepEqual(launchCheck({ CETECH_ORDER_WEBHOOK_TOPICS: SHOP_TOPICS.join(",") }).problems, [])
  for (const wrong of ["order.cancelled", "order.placed", "all"]) {
    assert.deepEqual(shopTopics({ CETECH_ORDER_WEBHOOK_TOPICS: wrong }), [])
    assert.match(launchCheck({ CETECH_ORDER_WEBHOOK_TOPICS: `order.paid,${wrong}` }).problems.join(), new RegExp(`"${wrong}"`))
  }
})

test("each of Medusa's events becomes a message the shop can ask for", () => {
  assert.deepEqual([...new Set(Object.values(SHOP_EVENTS))].sort(), [...SHOP_TOPICS].sort())
})

test("a message's id follows from what happened, in the shape of a UUID", () => {
  const id = messageId("order.paid", "pay_1")
  assert.equal(id, messageId("order.paid", "pay_1"))
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.equal(new Set([id, messageId("order.paid", "pay_2"), messageId("order.refunded", "pay_1")]).size, 3)
})

test("ready to collect goes by the Bridge's mark, and not once the goods are taken back or handed over", () => {
  const metadata = { cetech_ready_to_collect: "pickup-ready:order_1:SO-1", cetech_collect_by: "2026-12-29" }
  assert.equal(readyToCollect({ metadata, canceled_at: null, delivered_at: null }), true)
  for (const not of [undefined, null, {}, { metadata: null }, { metadata: { erpnext_delivery_note: "DN-1" } }, { metadata: { cetech_collect_by: "2026-12-29" } }, { metadata, canceled_at: "2026-12-26" }, { metadata, delivered_at: "2026-12-26" }]) assert.equal(readyToCollect(not), false)
})

test("tracking keeps a real link and leaves out Admin's empty one", () => {
  assert.deepEqual(trackingOf([{ tracking_number: "A1", tracking_url: "https://courier.example/A1" }, { tracking_number: " B2 ", tracking_url: "#" }, { tracking_number: "", tracking_url: "javascript:alert(1)" }, null]), [
    { number: "A1", url: "https://courier.example/A1" }, { number: "B2", url: null },
  ])
  assert.deepEqual(trackingOf(undefined), [])
})

test("a refund's message keeps its own refund, also when a second one was made before a later try", () => {
  const refunds = [{ id: "ref_2", created_at: "2026-12-25T10:00:20Z" }, { id: "ref_1", created_at: "2026-12-25T10:00:00Z" }]
  assert.equal(refundOf(refunds, new Date("2026-12-25T10:00:01Z"))?.id, "ref_1")
  assert.equal(refundOf(refunds, new Date("2026-12-25T10:00:21Z"))?.id, "ref_2")
  assert.equal(refundOf([], new Date()), undefined)
})

test("one run is one try; Medusa runs again only after what may improve", async () => {
  const config = { url: "https://shop.example.test/x", secret: "test-only-shop-webhook-secret-000000000002" }
  let tries = 0
  const answer = await sendOnce(config, { id: "1", topic: "order.paid" }, async () => { tries++; return { status: 500, text: async () => "" } })
  assert.deepEqual([answer.ok, answer.status, tries], [false, 500, 1])
  assert.deepEqual([0, 429, 500, 503].map(mayImprove), [true, true, true, true])
  assert.deepEqual([200, 302, 401, 404].map(mayImprove), [false, false, false, false])
})
