import { test } from "node:test"
import assert from "node:assert/strict"
import { linesOutsideChannel, outsideChannelMessage, variantsOutsideChannel } from "../src/lib/channel-guard.ts"

test("a variant is refused unless its product is in the cart's channel (CM-026)", () => {
  const variants = [
    { id: "variant_in", product: { sales_channels: [{ id: "sc_matlao" }, { id: "sc_next" }] } },
    { id: "variant_other", product: { sales_channels: [{ id: "sc_next" }] } },
    { id: "variant_none", product: { sales_channels: [] } },
    { id: "variant_null", product: null },
  ]
  assert.deepEqual(variantsOutsideChannel(variants, "sc_matlao"), ["variant_other", "variant_none", "variant_null"])
  assert.deepEqual(variantsOutsideChannel([], "sc_matlao"), [])
})

test("the refusal names products in plain words, never ids (MX-006)", () => {
  const variants = [
    { id: "variant_a", title: "One", product: { title: "Matte paint 4L", sales_channels: [] } },
    { id: "variant_b", title: "Red", product: { title: "Kettle", sales_channels: [] } },
    { id: "variant_c", product: null },
  ]
  assert.equal(outsideChannelMessage(variants, ["variant_a"]), 'Not sold in this shop: "Matte paint 4L". Remove it from your basket to continue.')
  const many = outsideChannelMessage(variants, ["variant_a", "variant_b", "variant_c"])
  assert.equal(many, 'Not sold in this shop: "Matte paint 4L", "Kettle" (Red) and an item in your basket. Remove them from your basket to continue.')
  assert.doesNotMatch(many, /variant_/)
})

test("paid lines whose product left the shop are flagged (MX-002)", () => {
  const order = {
    sales_channel_id: "sc_matlao",
    items: [
      { id: "item_in", product_title: "Kettle", variant: { product: { sales_channels: [{ id: "sc_matlao" }] } } },
      { id: "item_out", product_title: "Paint", variant: { product: { sales_channels: [{ id: "sc_next" }] } } },
      { id: "item_gone", title: "Old lamp", variant: null },
      null,
    ],
  }
  assert.deepEqual(linesOutsideChannel(order), [{ item_id: "item_out", title: "Paint" }, { item_id: "item_gone", title: "Old lamp" }])
  assert.deepEqual(linesOutsideChannel({ sales_channel_id: null, items: order.items }), [])
})
