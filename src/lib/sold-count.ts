// How many of each product a shop has sold (the "126 sold" line and best sellers of the CETECH
// shop's product page). Only this shop's paid online orders in Medusa are counted: not the tills,
// not the older WooCommerce shop, and not orders that were cancelled or paid back in full.
//
// This file needs no Medusa, so the tests can run it directly.

export type Sold = { product_id: string; units: number }

/** As many products as one question may name, and the most a list of best sellers holds. */
export const MOST = 100

/**
 * One row for each product of one sales channel. The order's own version is read, so an order that
 * staff edited counts as it stands now, and goods that came back are taken off.
 */
export const soldSql = (days: number | null) => `
  select line.product_id, sum(item.quantity - item.return_received_quantity - item.written_off_quantity)::float as units
  from "order" o
  join order_item item on item.order_id = o.id and item.version = o.version and item.deleted_at is null
  join order_line_item line on line.id = item.item_id and line.deleted_at is null
  where o.sales_channel_id = ?
    and o.deleted_at is null and o.canceled_at is null and o.is_draft_order = false
    and line.product_id is not null${days ? `
    and o.created_at >= now() - interval '${days} days'` : ""}
    and exists (
      select 1 from order_payment_collection link
      join payment_collection paid on paid.id = link.payment_collection_id and paid.deleted_at is null
      where link.order_id = o.id and link.deleted_at is null
        and coalesce(paid.captured_amount, 0) > coalesce(paid.refunded_amount, 0)
    )
  group by line.product_id
  having sum(item.quantity - item.return_received_quantity - item.written_off_quantity) > 0
  order by units desc, line.product_id`

/** The periods a shop may ask for. A short list, because each is counted and kept on its own. */
const PERIODS = [7, 30, 90, 365]

/** Null for all time; undefined when the period is not one of ours. */
export function periodOf(days: unknown): number | null | undefined {
  if (days === undefined) return null
  return PERIODS.find((period) => String(period) === days)
}

/** The product ids a question names, once each; null when it names none; undefined when it can't be answered. */
export function askedFor(ids: unknown): string[] | null | undefined {
  if (ids === undefined) return null
  if (typeof ids !== "string") return undefined
  const named = [...new Set(ids.split(",").map((id) => id.trim()).filter(Boolean))]
  return named.length && named.length <= MOST && named.every((id) => /^prod_[A-Za-z0-9]{1,60}$/.test(id)) ? named : undefined
}

/** The products asked for, with 0 for one that never sold; or, with no names, the best sellers first. */
export function soldAnswer(all: Sold[], ids: string[] | null): Sold[] {
  if (!ids) return all.slice(0, MOST)
  const units = new Map(all.map((row) => [row.product_id, row.units]))
  return ids.map((product_id) => ({ product_id, units: units.get(product_id) ?? 0 }))
}
