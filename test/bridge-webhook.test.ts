import { test } from "node:test"
import assert from "node:assert/strict"
import { BRIDGE_TOPICS, buildEvent, isGenuine, sendEvent, signatureOf, webhookConfig } from "../src/lib/bridge-webhook.ts"

const SECRET = "test-only-bridge-webhook-secret-0000000001"
const config = { url: "https://bridge.example.test/hook", secret: SECRET }
const order = { id: "order_01A", display_id: 12, status: "pending", payment_status: "captured", fulfillment_status: "not_fulfilled", sales_channel_id: "sc_1", currency_code: "ghs", created_at: "2026-12-18T10:00:00Z", updated_at: new Date("2026-12-18T10:05:00Z"), canceled_at: null }

test("webhooks are off unless an https address and a long secret are set", () => {
  assert.equal(webhookConfig({}), null)
  assert.equal(webhookConfig({ BRIDGE_WEBHOOK_URL: "https://b.test/h", BRIDGE_WEBHOOK_SECRET: "short" }), null)
  assert.equal(webhookConfig({ BRIDGE_WEBHOOK_URL: "http://b.test/h", BRIDGE_WEBHOOK_SECRET: SECRET }), null)
  assert.deepEqual(webhookConfig({ BRIDGE_WEBHOOK_URL: " https://b.test/h ", BRIDGE_WEBHOOK_SECRET: SECRET }), { url: "https://b.test/h", secret: SECRET })
  assert.ok(webhookConfig({ BRIDGE_WEBHOOK_URL: "http://localhost:9911/hook", BRIDGE_WEBHOOK_SECRET: SECRET }))
})

test("the CETECH shop's address has its own settings and never stands in for the Bridge's", () => {
  const env = { CETECH_ORDER_WEBHOOK_URL: "https://shop.test/intl/order-placed", CETECH_ORDER_WEBHOOK_SECRET: SECRET }
  assert.deepEqual(webhookConfig(env, "CETECH_ORDER"), { url: "https://shop.test/intl/order-placed", secret: SECRET })
  assert.equal(webhookConfig(env), null)
  assert.equal(webhookConfig({ BRIDGE_WEBHOOK_URL: "https://b.test/h", BRIDGE_WEBHOOK_SECRET: SECRET }, "CETECH_ORDER"), null)
})

test("the signature is base64 HMAC-SHA256 of timestamp.body, and it checks", () => {
  const body = '{"a":1}'
  // A fixed vector, so the Bridge team can test their side against it.
  assert.equal(signatureOf("secret", "1700000000", body), "SfJOU3QHdD+koCQrtjuUuaR+6Zy74HHM2KIlUK5BFoY=")
  const sig = signatureOf(SECRET, "1700000000", body)
  assert.equal(isGenuine(SECRET, "1700000000", body, sig, 1700000100), true)
  assert.equal(isGenuine(SECRET, "1700000000", body + " ", sig, 1700000100), false)
  assert.equal(isGenuine("another-secret-another-secret-0000", "1700000000", body, sig, 1700000100), false)
  assert.equal(isGenuine(SECRET, "1700000000", body, sig, 1700000000 + 301), false, "too old")
  assert.equal(isGenuine(SECRET, "abc", body, sig, 1700000100), false)
})

test("the message carries the order's states and no customer details", () => {
  const event = buildEvent("payment.captured", { ...order, email: "buyer@example.test", shipping_address: { first_name: "A" } } as any, { payment_id: "pay_1" }, new Date("2026-12-18T10:06:00Z"), "evt-1")
  assert.deepEqual(event, {
    id: "evt-1",
    topic: "payment.captured",
    occurred_at: "2026-12-18T10:06:00.000Z",
    order: { id: "order_01A", display_id: 12, status: "pending", payment_status: "captured", fulfillment_status: "not_fulfilled", sales_channel_id: "sc_1", currency_code: "GHS", created_at: "2026-12-18T10:00:00.000Z", updated_at: "2026-12-18T10:05:00.000Z", canceled_at: null },
    payment_id: "pay_1",
  })
  assert.ok(!JSON.stringify(event).includes("buyer@example.test"))
})

test("the topics are the order's life: placed, paid, refunded, cancelled, fulfilled, completed", () => {
  for (const t of ["order.placed", "order.canceled", "order.fulfillment_created", "payment.captured", "payment.refunded"]) assert.ok(BRIDGE_TOPICS.includes(t as any), t)
})

test("a message is signed; 5xx and network errors are tried again with the same event id, 4xx is not", async () => {
  const event = buildEvent("order.placed", order, {}, new Date(), "evt-2")
  const calls: any[] = []
  const answers = [() => { throw new Error("ECONNRESET") }, () => ({ status: 503 }), () => ({ status: 200 })]
  const result = await sendEvent(config, event, async (url, init) => {
    calls.push({ url, init })
    const a = answers[calls.length - 1]()
    return { status: a.status, text: async () => "" }
  }, async () => {}, () => 1700000000)
  assert.equal(result.ok, true)
  assert.equal(calls.length, 3)
  for (const { url, init } of calls) {
    assert.equal(url, config.url)
    assert.equal(init.headers["x-medusa-event-id"], "evt-2")
    assert.equal(init.headers["x-medusa-topic"], "order.placed")
    assert.equal(init.redirect, "manual")
    assert.ok(isGenuine(SECRET, init.headers["x-medusa-timestamp"], init.body, init.headers["x-medusa-signature"], 1700000000))
  }

  let tries = 0
  const refused = await sendEvent(config, event, async () => { tries++; return { status: 401, text: async () => "no" } }, async () => {})
  assert.deepEqual([refused.ok, refused.status, tries], [false, 401, 1])
  tries = 0
  const moved = await sendEvent(config, event, async () => { tries++; return { status: 302, text: async () => "" } }, async () => {})
  assert.deepEqual([moved.ok, tries], [false, 1])
})
