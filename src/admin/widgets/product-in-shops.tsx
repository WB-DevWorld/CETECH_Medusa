import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { useQueryClient } from "@tanstack/react-query"
import { Alert, Badge, Button, Container, Heading, Text } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import type { ShopState } from "../../lib/shop-results"
import type { ProductResults } from "../../lib/shop-results-query"
import { call } from "../lib/call"

// Top of the product's page: whether shoppers can buy it in each shop, why not, and what to do next
// (CM-059, src/lib/shop-results.ts). Publish is here too, with the shops it opens named first.
// src/migration-scripts/guidance-first.ts puts it at the top, by its id.

const COLOURS: Record<ShopState, "grey" | "orange" | "red" | "green"> = { not_in_shop: "grey", hidden_draft: "orange", cannot_be_bought: "red", sold_out: "orange", for_sale: "green" }

const ProductInShops = ({ data }: { data: { id: string } }) => {
  const [product, setProduct] = useState<ProductResults | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [published, setPublished] = useState(false)
  const pages = useQueryClient()

  const load = useCallback(async () => {
    try {
      setProduct((await call<{ products: ProductResults[] }>(`/admin/bridge/shop-results?product_id=${data.id}`)).products[0] ?? null)
      setError(null)
    } catch (e) { setError((e as Error).message) }
  }, [data.id])
  // The page hands over the product again after each change on it.
  useEffect(() => { load() }, [load, data])

  const publish = async () => {
    setBusy(true)
    try {
      await call(`/admin/products/${data.id}`, { status: "published" })
      setPublished(true)
      // Medusa's own cards on this page would go on saying "Draft".
      pages.invalidateQueries({ queryKey: ["products"] })
      setAsking(false)
      await load()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const waiting = product?.shops.filter((s) => s.state === "hidden_draft") ?? []
  const inside = product?.shops.filter((s) => s.state !== "not_in_shop") ?? []
  const outside = product?.shops.filter((s) => s.state === "not_in_shop") ?? []
  const ready = waiting.filter((s) => s.next?.where === "medusa")

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <Heading level="h2">Can shoppers buy it?</Heading>
        {ready.length > 0 && !asking && <Button size="small" onClick={() => { setAsking(true); setPublished(false) }}>Publish</Button>}
      </div>
      {error && <div className="px-6 py-4"><Alert variant="error">{error} <button type="button" className="underline" onClick={load}>Try again</button></Alert></div>}
      {asking && (
        <div className="flex flex-col gap-3 px-6 py-4" role="group" aria-label="Publish this product">
          <Text size="small">Shoppers see it at once in: {waiting.map((s) => s.name).join(", ")}. Have you looked at its name, pictures and price on this page?{product?.pictures === 0 && " It has no picture yet."}</Text>
          <div className="flex gap-2">
            <Button size="small" autoFocus isLoading={busy} onClick={publish}>Yes, publish it</Button>
            <Button size="small" variant="secondary" disabled={busy} onClick={() => setAsking(false)}>Not yet</Button>
          </div>
        </div>
      )}
      {published && <div className="px-6 py-4" role="status"><Alert variant="success">Published. <Link className="underline" to="/to-do">Return to To do</Link></Alert></div>}
      <ul className="divide-y">
        {inside.map((s) => (
          <li key={s.sales_channel_id} className="flex flex-col gap-1 px-6 py-3">
            <div className="flex flex-wrap items-center gap-2"><Text size="small" weight="plus">{s.name}</Text><Badge size="2xsmall" color={COLOURS[s.state]}>{s.label}</Badge></div>
            {s.next && <Text size="small">Next: {s.next.where === "medusa" ? "look it through, then press Publish." : s.next.message}</Text>}
            {s.reasons.map((r) => <Text key={r.code} size="small" className="text-ui-fg-subtle">{r.message}{r.skus.length > 0 && ` ${r.skus.slice(0, 5).join(", ")}${r.skus.length > 5 ? ` and ${r.skus.length - 5} more` : ""}`}</Text>)}
          </li>
        ))}
        {outside.length > 0 && <li className="px-6 py-3"><Text size="small" className="text-ui-fg-subtle">Not in: {outside.map((s) => s.name).join(", ")}.</Text></li>}
      </ul>
      {!product && !error && <div className="px-6 py-4"><Text size="small" className="text-ui-fg-subtle">Looking in each shop…</Text></div>}
    </Container>
  )
}

export const config = defineWidgetConfig({ id: "cetech-product-in-shops", zone: "product.details" })
export default ProductInShops
