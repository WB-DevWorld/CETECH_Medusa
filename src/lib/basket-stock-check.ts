import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { notEnoughMessage, stockNeeds, type BasketLine, type StockVariant } from "./basket-stock"

type Container = { resolve: (key: string) => any }

/**
 * Refuses a basket whose lines together need more than the shop's locations have free (issue 63).
 * `sharedOnly` looks only at stock that several variants draw on, because Medusa itself checks a
 * line on its own when it is added or raised.
 */
export async function refuseMoreThanStock(container: Container, channelId: string | null | undefined, lines: BasketLine[], { sharedOnly = false } = {}): Promise<void> {
  const ids = [...new Set(lines.map((l) => l.variant_id).filter((id): id is string => !!id))]
  if (!channelId || !ids.length || (sharedOnly && ids.length < 2)) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product_variant",
    fields: ["id", "title", "manage_inventory", "allow_backorder", "product.title", "inventory_items.inventory_item_id", "inventory_items.required_quantity"],
    filters: { id: ids },
  })
  const variants = data as StockVariant[]
  const needs = stockNeeds(lines, variants).filter((need) => !sharedOnly || need.variant_ids.length > 1)
  if (!needs.length) return
  const { data: [channel] } = await query.graph({ entity: "sales_channel", fields: ["id", "stock_locations.id"], filters: { id: channelId } })
  const locations = ((channel?.stock_locations ?? []) as ({ id: string } | null)[]).flatMap((l) => (l ? [l.id] : []))
  const inventory = container.resolve(Modules.INVENTORY)
  const enough = await Promise.all(needs.map((need) => (locations.length ? inventory.confirmInventory(need.inventory_item_id, locations, need.quantity) : false)))
  const short = needs.filter((_, i) => !enough[i])
  if (short.length) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, notEnoughMessage(short, variants), MedusaError.Codes.INSUFFICIENT_INVENTORY)
  }
}
