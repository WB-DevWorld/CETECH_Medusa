import { test } from "node:test"
import assert from "node:assert/strict"
import { notEnoughMessage, stockNeeds, stockWords, type StockVariant } from "../src/lib/basket-stock.ts"

const single: StockVariant = { id: "v_single", title: "Single", manage_inventory: true, allow_backorder: false, product: { title: "Hinge" }, inventory_items: [{ inventory_item_id: "iitem_1", required_quantity: 1 }] }
const box: StockVariant = { ...single, id: "v_box", title: "Box of 50", inventory_items: [{ inventory_item_id: "iitem_1", required_quantity: 50 }] }
const other: StockVariant = { ...single, id: "v_other", title: "Default", product: { title: "Paint" }, inventory_items: [{ inventory_item_id: "iitem_2" }] }

test("a pack and its single piece are added up on the stock they share (issue 63)", () => {
  assert.deepEqual(stockNeeds([{ variant_id: "v_box", quantity: 2 }, { variant_id: "v_single", quantity: 30 }, { variant_id: "v_other", quantity: 4 }], [single, box, other]), [
    { inventory_item_id: "iitem_1", quantity: 130, variant_ids: ["v_box", "v_single"] },
    { inventory_item_id: "iitem_2", quantity: 4, variant_ids: ["v_other"] },
  ])
})

test("the same variant on two lines is one buyer of its stock", () => {
  assert.deepEqual(stockNeeds([{ variant_id: "v_single", quantity: 2 }, { variant_id: "v_single", quantity: 3 }], [single]), [{ inventory_item_id: "iitem_1", quantity: 5, variant_ids: ["v_single"] }])
})

test("a variant without counted stock, or that may be sold ahead, needs none; neither does a line without a variant", () => {
  const plan = { ...single, id: "v_plan", manage_inventory: false }
  const ahead = { ...single, id: "v_ahead", allow_backorder: true }
  assert.deepEqual(stockNeeds([{ variant_id: "v_plan", quantity: 1 }, { variant_id: "v_ahead", quantity: 9 }, { variant_id: null, quantity: 1 }], [plan, ahead]), [])
})

test("the refusal names products in plain words, never ids", () => {
  // Matlao's shop recognises sold-out goods by "not enough stock" (31 Dec 2026): keep these words, as below.
  const [need] = stockNeeds([{ variant_id: "v_box", quantity: 2 }, { variant_id: "v_single", quantity: 30 }], [single, box])
  assert.equal(notEnoughMessage([need], [single, box]), 'Not enough stock for your basket: "Hinge" (Box of 50) and "Hinge" (Single). Lower the quantity to continue.')
  assert.equal(notEnoughMessage([{ ...need, variant_ids: ["gone"] }], []), "Not enough stock for your basket: an item in your basket. Lower the quantity to continue.")
})

test("Medusa's own words about stock are said for the shopper, without ids (CM-073)", () => {
  const ids = "Not enough stock available for item iitem_1 at location sloc_1"
  assert.match(stockWords("Some variant does not have the required inventory", false) ?? "", /Choose a lower number/)
  assert.match(stockWords(ids, true) ?? "", /don't pay again/)
  assert.doesNotMatch(stockWords(ids, true)!, /iitem|sloc/)
  // Matlao's shop recognises sold-out goods by these words (31 Dec 2026). Without them a customer who has paid
  // is not told so. Don't change them before Matlao says that it reads the code.
  for (const placing of [false, true]) assert.match(stockWords(ids, placing)!, /not enough stock/)
  assert.equal(stockWords("Not enough stock for your basket: \"Hinge\".", false), null, "our own words stay")
  assert.equal(stockWords(undefined, false), null)
})
