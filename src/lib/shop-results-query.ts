import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, getVariantAvailability, Modules, QueryContext } from "@medusajs/framework/utils"
import { GHANA } from "../scripts/ghana"
import { shopResult, type ShopResult } from "./shop-results"

// Reads what ./shop-results.ts judges (CM-059). Prices and stock are worked out by Medusa as for a shopper.

export type ProductResults = {
  product_id: string; external_id: string | null; title: string; handle: string; status: string; pictures: number
  /** The product's page in Medusa Admin, below the server's address. */
  admin_path: string
  /** `currency`: what the answer was worked out in; null while no region sells to Ghana. */
  shops: ({ sales_channel_id: string; name: string; currency: string | null } & ShopResult)[]
}

export async function shopResults(scope: MedusaContainer, filters: Record<string, unknown>, take: number): Promise<ProductResults[]> {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY)
  const regions = await scope.resolve(Modules.REGION).listRegions({}, { relations: ["countries"], take: 100 })
  const region = regions.find((r) => r.countries?.some((c) => c.iso_2 === GHANA.country))
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "external_id", "title", "handle", "status", "thumbnail", "images.id", "sales_channels.id", "variants.id", "variants.sku", "variants.title", "variants.manage_inventory", "variants.allow_backorder", ...(region ? ["variants.calculated_price.*"] : [])],
    filters,
    pagination: { take, order: { created_at: "ASC" } },
    ...(region ? { context: { variants: { calculated_price: QueryContext({ region_id: region.id, currency_code: region.currency_code }) } } } : {}),
  } as never)
  const products = data as any[]
  const channels = await scope.resolve(Modules.SALES_CHANNEL).listSalesChannels({ is_disabled: false }, { take: 100, order: { created_at: "ASC" } })
  const counted = products.flatMap((p) => (p.variants ?? []).filter((v: any) => v.manage_inventory).map((v: any) => v.id as string))
  const stock = new Map(await Promise.all(channels.map(async (c) =>
    [c.id, counted.length ? await getVariantAvailability(query as never, { variant_ids: counted, sales_channel_id: c.id }) : {}] as const)))

  return products.map((p) => {
    const pictures = (p.images ?? []).length || (p.thumbnail ? 1 : 0)
    const inShops = new Set((p.sales_channels ?? []).map((c: any) => c?.id))
    return {
      product_id: p.id, external_id: p.external_id ?? null, title: p.title, handle: p.handle, status: p.status, pictures, admin_path: `/app/products/${p.id}`,
      shops: channels.map((c) => ({
        sales_channel_id: c.id, name: c.name, currency: region?.currency_code ?? null,
        ...shopResult({
          status: p.status,
          variants: (p.variants ?? []).map((v: any) => ({
            id: v.id, sku: v.sku ?? null, title: v.title ?? null, allow_backorder: !!v.allow_backorder,
            price: v.calculated_price?.calculated_amount ?? null,
            available: v.manage_inventory ? stock.get(c.id)?.[v.id]?.availability ?? 0 : null,
          })),
        }, inShops.has(c.id)),
      })),
    }
  })
}
