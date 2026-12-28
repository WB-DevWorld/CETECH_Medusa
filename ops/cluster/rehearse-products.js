// Made-up products for rehearse.sh, run with `medusa exec` on the pretend servers only: 60 to look at,
// and one, "scarce", with 40 pieces, to see that no more than 40 are ever sold.
const { createProductsWorkflow, createProductCategoriesWorkflow, createInventoryLevelsWorkflow } = require("@medusajs/medusa/core-flows")

exports.default = async ({ container }) => {
  const query = container.resolve("query")
  const { data: channels } = await query.graph({ entity: "sales_channel", fields: ["id", "name"] })
  const { data: [profile] } = await query.graph({ entity: "shipping_profile", fields: ["id"] })
  const { data: locations } = await query.graph({ entity: "stock_location", fields: ["id", "metadata", "sales_channels.name"] })
  const { result: categories } = await createProductCategoriesWorkflow(container).run({
    input: { product_categories: Array.from({ length: 12 }, (_, i) => ({ name: `Category ${i}`, is_active: true })) } })
  const text = "Made-up product for a rehearsal, with a description of ordinary length. ".repeat(12)
  const make = (handle, i, sizes) => ({
    title: `Load product ${handle}`, handle, description: text, status: "published", shipping_profile_id: profile.id,
    images: Array.from({ length: 5 }, (_, m) => ({ url: `https://example.com/${i}-${m}.jpg` })), thumbnail: `https://example.com/${i}-0.jpg`,
    category_ids: [categories[i % 12].id], sales_channels: channels.map((c) => ({ id: c.id })),
    metadata: { company: "cb", company_name: "Consolidated Businesses", owner: "cb" },
    options: [{ title: "Size", values: sizes }],
    variants: sizes.map((s, n) => ({ title: s, sku: `${handle}-${s}`, options: { Size: s }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 + i + n }] })),
  })
  const products = [...Array.from({ length: 60 }, (_, i) => make(`load-${i}`, i, ["S", "M", "L"])), make("scarce", 60, ["One"])]
  for (let a = 0; a < products.length; a += 20) {
    const { result } = await createProductsWorkflow(container).run({ input: { products: products.slice(a, a + 20) } })
    const { data } = await query.graph({ entity: "product", fields: ["handle", "variants.inventory_items.inventory_item_id"], filters: { id: result.map((p) => p.id) } })
    const levels = data.flatMap((p) => p.variants.flatMap((v) => v.inventory_items.flatMap((x) => locations.map((l) => ({
      inventory_item_id: x.inventory_item_id, location_id: l.id, stocked_quantity: p.handle === "scarce" ? (l.metadata?.company === "cb" ? 40 : 0) : 100000 })))))
    await createInventoryLevelsWorkflow(container).run({ input: { inventory_levels: levels } })
  }
  console.log(`${products.length} products, ${locations.length} locations: ${locations.map((l) => l.sales_channels?.map((c) => c.name).join("+")).join(" | ")}`)
}
