import { test } from "node:test"
import assert from "node:assert/strict"
import { BRIDGE_RULES, bridgeMayCall, bridgeOwned, isBridgeKey, isBridgeUser, markBridgeMade, pathOf } from "../src/lib/bridge-access.ts"

const ok = (method: string, url: string, body?: unknown) => assert.deepEqual(bridgeMayCall(method, url, body), { allowed: true }, `${method} ${url}`)
const no = (method: string, url: string, body?: unknown) => assert.equal(bridgeMayCall(method, url, body).allowed, false, `${method} ${url}`)

test("every read the Bridge's Medusa client makes is allowed (PRs 32, 34, 36)", () => {
  ok("GET", "/admin/regions?fields=id,currency_code&limit=50")
  ok("GET", "/admin/products?fields=id&limit=1")
  ok("GET", "/admin/products?external_id=PIM-1&fields=id,*variants&limit=50&offset=0")
  ok("GET", "/admin/products/prod_01ABC?fields=id")
  ok("GET", "/admin/stock-locations?fields=id,name,metadata&limit=50&offset=0")
  ok("GET", "/admin/inventory-items?fields=id,sku,title,*location_levels")
  ok("GET", "/admin/inventory-items/iitem_01ABC?fields=id")
  ok("GET", "/admin/orders?created_at[$gte]=2026-12-01T00:00:00Z&order=created_at")
  ok("GET", "/admin/orders/order_01ABC?fields=id")
  ok("GET", "/admin/reservations?line_item_id[]=ordli_1")
  ok("GET", "/admin/stores?fields=id,name,metadata")
  ok("GET", "/admin/sales-channels")
  ok("GET", "/admin/shipping-profiles")
  ok("GET", "/admin/shipping-options/so_01ABC?fields=id")
  ok("HEAD", "/admin/regions")
  ok("GET", "/admin/bridge/shop-results?external_id=PIM-1,PIM-2")
})

test("every write the Bridge's Medusa client makes is allowed", () => {
  ok("POST", "/admin/inventory-items/iitem_01A/location-levels/sloc_01B?fields=id", { stocked_quantity: 4 })
  ok("POST", "/admin/inventory-items/iitem_01A/location-levels", { location_id: "sloc_01B", stocked_quantity: 0 })
  ok("POST", "/admin/orders/order_01A/fulfillments", { items: [], location_id: "sloc_1" })
  ok("POST", "/admin/orders/order_01A/fulfillments/ful_01B/shipments?fields=id", { items: [{ id: "ordli_1", quantity: 1 }] })
  ok("POST", "/admin/orders/order_01A/fulfillments/ful_01B/mark-as-delivered?fields=id", {})
  ok("POST", "/admin/products", { title: "x", status: "draft", variants: [] })
  ok("POST", "/admin/products/prod_01A", { title: "x", metadata: {} })
  ok("POST", "/admin/products/prod_01A/variants", { title: "x" })
  ok("POST", "/admin/products/prod_01A/variants/variant_01B", { prices: [] })
  ok("POST", "/admin/products/prod_01A/options/opt_01B", { title: "Size", values: ["S"] })
})

test("everything else is refused", () => {
  no("DELETE", "/admin/products/prod_01A")
  no("POST", "/admin/bridge/shop-results")
  no("GET", "/admin/to-do")
  no("GET", "/admin/orders/order_01A/next-step")
  no("DELETE", "/admin/inventory-items/iitem_01A/location-levels/sloc_01B")
  no("POST", "/admin/products/batch", { delete: ["prod_1"] })
  no("POST", "/admin/products/prod_01A/variants/batch")
  no("POST", "/admin/orders/order_01A/cancel")
  no("POST", "/admin/orders/order_01A/archive")
  no("POST", "/admin/orders/order_01A/fulfillments/ful_01B/cancel")
  no("POST", "/admin/orders/order_01A/fulfillments/ful_01B/shipments/batch")
  no("GET", "/admin/orders/order_01A/fulfillments/ful_01B/shipments")
  no("POST", "/admin/payments/pay_01A/refund")
  no("POST", "/admin/payments/pay_01A/capture")
  no("POST", "/admin/api-keys", { type: "secret" })
  no("GET", "/admin/api-keys")
  no("GET", "/admin/users")
  no("POST", "/admin/users/me")
  no("GET", "/admin/customers")
  no("POST", "/admin/stores/store_1", { metadata: {} })
  no("POST", "/admin/stock-locations/sloc_1", { metadata: {} })
  no("POST", "/admin/price-lists")
  no("PUT", "/admin/products/prod_01A")
  no("PATCH", "/admin/products/prod_01A")
  no("GET", "/admin/orders/order_01A/changes")
  no("GET", "/admin/products/prod_1/../../users")
  no("GET", "/admin/products/prod_%2e%2e")
  no("GET", "/admin//users")
  no("GET", "/admin/productsX")
  no("POST", "/admin/products/prod_01A/variants/variant_01B/inventory-items")
})

test("a product's change may not carry its variants or a status", () => {
  no("POST", "/admin/products/prod_01A", { variants: [] })
  no("POST", "/admin/products/prod_01A", { status: "published" })
  ok("POST", "/admin/products", { status: "draft", variants: [] })
})

test("paths are compared without their query string or a trailing slash", () => {
  assert.equal(pathOf("/admin/regions/?x=1"), "/admin/regions")
  assert.equal(pathOf("/admin/orders#x"), "/admin/orders")
  ok("GET", "/admin/regions/")
})

test("every rule is a whole-path match on /admin", () => {
  for (const rule of BRIDGE_RULES) {
    assert.ok(rule.path.source.replace(/\\\//g, "/").startsWith("^/admin/") && rule.path.source.endsWith("$"), rule.path.source)
  }
})

test("who is the Bridge: its flagged user, or a key made for it or titled for it", () => {
  assert.equal(isBridgeUser({ metadata: { commerce_bridge: true } }), true)
  assert.equal(isBridgeUser({ metadata: { commerce_bridge: "true" } }), false)
  assert.equal(isBridgeUser({ metadata: null }), false)
  assert.equal(isBridgeUser(null), false)
  assert.equal(isBridgeKey({ title: "Commerce Bridge" }, null), true)
  assert.equal(isBridgeKey({ title: "commerce bridge (staging)" }, { metadata: {} }), true)
  assert.equal(isBridgeKey({ title: "Reports" }, { metadata: { commerce_bridge: true } }), true)
  assert.equal(isBridgeKey({ title: "Reports" }, { metadata: {} }), false)
})

test("delivery days and hours: the Bridge may read and set them, and not remove them", () => {
  ok("GET", "/admin/bridge/delivery-settings")
  ok("POST", "/admin/bridge/delivery-settings", { version: 1 })
  no("DELETE", "/admin/bridge/delivery-settings?company=cb")
  no("POST", "/admin/delivery-holidays", {})
})

test("tax: the Bridge may read and set company tax lines, and nothing else of tax", () => {
  ok("GET", "/admin/bridge/tax-lines")
  ok("GET", "/admin/bridge/tax-lines?company=cb")
  ok("POST", "/admin/bridge/tax-lines", { company: "cetech", enabled: true, included_in_price: true, lines: [] })
  no("DELETE", "/admin/bridge/tax-lines")
  no("POST", "/admin/bridge/tax-lines/x")
  no("GET", "/admin/tax-regions")
  no("POST", "/admin/tax-regions")
  no("GET", "/admin/tax-rates")
  no("POST", "/admin/tax-rates/txr_01A", { rate: 0 })
  no("POST", "/admin/tax-rates/txr_01A/rules", {})
  no("GET", "/admin/bridge-access")
  const tax = BRIDGE_RULES.filter((r) => /tax/.test(r.path.source))
  assert.deepEqual(tax.map((r) => `${r.method} ${r.path.source.replace(/\\\//g, "/")}`), ["GET ^/admin/bridge/tax-lines$", "POST ^/admin/bridge/tax-lines$"])
})

test("categories: read, make and change, but never show, hide or re-address one (issue 53)", () => {
  ok("GET", "/admin/product-categories?external_id=PIM-1&fields=id")
  ok("GET", "/admin/product-categories/pcat_01A")
  ok("POST", "/admin/product-categories", { name: "Drills", handle: "drills", is_active: true, is_internal: false })
  ok("POST", "/admin/product-categories/pcat_01A", { name: "Drills", parent_category_id: "pcat_01B" })
  for (const field of ["is_active", "is_internal", "handle"]) no("POST", "/admin/product-categories/pcat_01A", { [field]: "x" })
  no("DELETE", "/admin/product-categories/pcat_01A")
  no("POST", "/admin/product-categories/pcat_01A/products", { add: [] })
})

test("trade prices: a trade price list is always for customer groups (issue 64)", () => {
  const list = (rules?: unknown) => ({ title: "Trade", description: "x", type: "override", rules })
  ok("POST", "/admin/customer-groups", { name: "Trade" })
  ok("POST", "/admin/customer-groups/cusgroup_01A/customers", { add: ["cus_1"], remove: [] })
  ok("POST", "/admin/price-lists", list({ "customer.groups.id": ["cusgroup_01A"] }))
  ok("GET", "/admin/price-lists/plist_01A?fields=id,*prices")
  ok("POST", "/admin/price-lists/plist_01A/prices/batch", { create: [], update: [], delete: [] })
  for (const rules of [undefined, {}, { "customer.groups.id": [] }, { region_id: ["reg_1"] }, { "customer.groups.id": ["cusgroup_1"], region_id: ["reg_1"] }]) {
    no("POST", "/admin/price-lists", list(rules))
  }
  no("GET", "/admin/price-lists")
  no("GET", "/admin/customer-groups")
  no("GET", "/admin/customer-groups/cusgroup_01A")
  no("POST", "/admin/customer-groups/cusgroup_01A", { name: "x" })
  no("DELETE", "/admin/customer-groups/cusgroup_01A")
  no("POST", "/admin/price-lists/plist_01A", { status: "draft" })
  no("POST", "/admin/price-lists/plist_01A/products", { remove: [] })
  no("DELETE", "/admin/price-lists/plist_01A")
})

test("sale prices: a list for sales channels, with a start and an end (issue 64)", () => {
  const sale = { title: "Sale", description: "x", type: "sale", status: "active", starts_at: "2027-01-02T08:00:00Z", ends_at: "2027-01-09T08:00:00Z", rules: { sales_channel_id: ["sc_1"] } }
  ok("POST", "/admin/price-lists", sale)
  assert.equal(bridgeOwned("POST", "/admin/price-lists", sale), null, "no customer group to check")
  for (const change of [
    { rules: undefined }, { rules: {} }, { rules: { sales_channel_id: [] } }, { rules: { sales_channel_id: "sc_1" } }, { rules: { sales_channel_id: [""] } },
    { rules: { sales_channel_id: ["sc_1"], region_id: ["reg_1"] } }, { rules: { sales_channel_id: ["sc_1"], "customer.groups.id": ["cusgroup_1"] } },
    { type: "override" }, { starts_at: undefined }, { ends_at: null },
  ]) no("POST", "/admin/price-lists", { ...sale, ...change })
})

test("which groups, lists and prices must be the Bridge's own", () => {
  assert.deepEqual(bridgeOwned("POST", "/admin/customer-groups/cusgroup_1/customers", { add: ["cus_1"] }), { entity: "customer_group", ids: ["cusgroup_1"], priceIds: [] })
  assert.deepEqual(bridgeOwned("POST", "/admin/price-lists", { rules: { "customer.groups.id": ["cusgroup_1", "cusgroup_1"] } }), { entity: "customer_group", ids: ["cusgroup_1"], priceIds: [] })
  assert.deepEqual(bridgeOwned("GET", "/admin/price-lists/plist_1?fields=id"), { entity: "price_list", ids: ["plist_1"], priceIds: [] })
  assert.deepEqual(
    bridgeOwned("POST", "/admin/price-lists/plist_1/prices/batch", { create: [{ variant_id: "variant_1" }], update: [{ id: "price_1" }], delete: ["price_2"] }),
    { entity: "price_list", ids: ["plist_1"], priceIds: ["price_1", "price_2"] },
  )
  assert.equal(bridgeOwned("POST", "/admin/customer-groups", { name: "Trade" }), null)
  assert.equal(bridgeOwned("GET", "/admin/products"), null)
})

test("what the Bridge makes is marked as its own, whatever the request says", () => {
  const body = { name: "Trade", metadata: { erpnext: "Trade", commerce_bridge: false } }
  markBridgeMade("POST", "/admin/customer-groups", body)
  assert.deepEqual(body.metadata, { erpnext: "Trade", commerce_bridge: true })
  const product = { title: "x" }
  markBridgeMade("POST", "/admin/products", product)
  assert.deepEqual(product, { title: "x" })
})
