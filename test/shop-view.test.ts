import { test } from "node:test"
import assert from "node:assert/strict"
import { forShop, ownPart } from "../src/lib/shop-view.ts"
import { sellerOf } from "../src/lib/sellers.ts"

const metadata = {
  company: "cb",
  cetech_words_by_channel: { sc_a: { "en-GH": { title: "Brush" } }, sc_b: { "fr-TG": { title: "Brosse" } } },
  cetech_media_by_channel: { sc_b: { cetech_pictures: [] } },
  cetech_sellers: { sc_a: { ghs: { company: "cb" } }, sc_b: { ghs: { company: "cetech" } } },
}

test("a shop gets its own part, and everything that is for all shops", () => {
  assert.deepEqual(ownPart(metadata, ["sc_a"]), {
    company: "cb", cetech_words_by_channel: { sc_a: { "en-GH": { title: "Brush" } } }, cetech_media_by_channel: {}, cetech_sellers: { sc_a: { ghs: { company: "cb" } } },
  })
  assert.equal(ownPart(metadata, ["sc_a", "sc_b"]), metadata)
  for (const same of [null, undefined, "x", [], {}, { company: "cb" }, { cetech_sellers: {} }]) assert.equal(ownPart(same, ["sc_a"]), same)
})

test("an item sold only in other shops still says that nobody sells it here", () => {
  const seen = ownPart(metadata, ["sc_c"])
  assert.equal(sellerOf(metadata, "sc_c", "ghs"), null)
  assert.equal(sellerOf(seen, "sc_c", "ghs"), null)
  assert.ok(!JSON.stringify(seen).includes("sc_a"))
})

test("lists, single products and variants, with what is inside them; Medusa's own object is not changed", () => {
  const product = { id: "p", metadata, variants: [{ id: "v", metadata }] }
  const before = structuredClone(product)
  for (const body of [{ products: [product], count: 1 }, { product }, { variants: [{ id: "v", metadata, product }] }, { variant: { id: "v", metadata, product } }]) {
    const answer = JSON.stringify(forShop(body, ["sc_a"]))
    assert.ok(answer.includes("Brush") && !answer.includes("sc_b") && !answer.includes("Brosse"))
  }
  assert.deepEqual(product, before)
  assert.equal(forShop(null, ["sc_a"]), null)
  assert.deepEqual(forShop({ type: "not_found" }, []), { type: "not_found" })
})

test("a delivery wish may be one word for every shop, or one for each", () => {
  const wish = { cetech_delivery_wish: "pick_up_only" }
  assert.equal(ownPart(wish, ["sc_a"]), wish)
  assert.deepEqual(ownPart({ cetech_delivery_wish: { sc_a: "ask_first", sc_b: "not_delivered" } }, ["sc_a"]), { cetech_delivery_wish: { sc_a: "ask_first" } })
})
