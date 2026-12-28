// An order whose making was cut short (CM-055, issue 93). Medusa writes the order first, then its links to
// the basket and to the basket's payment collection, then the payment itself. A program that is killed in
// between leaves one of three:
//
// "copy": no links yet. The next try finds no order for the basket and makes a second one, which is the
//   paid one. The first stays behind, and the Bridge counts its pieces as sold until it is cancelled.
// "no-basket": only the link to the payment collection. Medusa refuses a second order for that payment, so
//   each next try fails ("Cannot create multiple links"), and a customer who paid gets no order.
// "no-payment": both links, but no payment. The next try answers with this order, so the customer sees
//   "order placed". Paystack's own message still writes the payment down; for Mobile Money none comes.
//   Its pieces may not be reserved.
//
// They are found here and staff are told. Nothing is changed, because a person must look first. An order
// that waits for Mobile Money has its payment from the start; one made in Medusa Admin, or for a Matlao
// plan, comes from no basket. None of those is found. This file needs no Medusa: the
// tests run it directly, and scripts/smoke-stop.mjs makes the three.

/** Long enough for the next try: a killed program holds the basket's lock for two minutes. */
export const GRACE_MINUTES = 10
export const LOOKBACK_HOURS = 48

/**
 * `other` is the order that the same customer's basket became. A "copy" must have such a basket: it is all
 * that tells it from an order that staff made in Admin without a payment. An order of 0 needs no payment.
 */
export const LONE_ORDERS_SQL = `
  select o.id, o.display_id, o.created_at, c.name as shop, k.kind, basket.other
    from "order" o
    left join sales_channel c on c.id = o.sales_channel_id
    left join order_cart b on b.order_id = o.id and b.deleted_at is null
    cross join lateral (
      select case when b.order_id is not null then 'no-payment'
                  when exists (select 1 from order_payment_collection l where l.order_id = o.id and l.deleted_at is null) then 'no-basket'
                  else 'copy' end as kind) k
    left join lateral (
      select cart.id, p.display_id as other
        from cart
        left join order_cart pc on pc.cart_id = cart.id and pc.deleted_at is null
        left join "order" p on p.id = pc.order_id and p.id <> o.id and p.canceled_at is null and p.deleted_at is null
       where k.kind = 'copy' and lower(cart.email) = lower(o.email) and cart.sales_channel_id is not distinct from o.sales_channel_id
         and cart.created_at <= o.created_at and (cart.completed_at is null or cart.completed_at >= o.created_at)
       order by p.id is null, p.created_at limit 1) basket on true
   where o.deleted_at is null and o.is_draft_order = false and o.status = 'pending'
     and o.created_at < now() - make_interval(mins => cast(:grace as int))
     and o.created_at > now() - make_interval(hours => cast(:lookback as int))
     and (k.kind <> 'copy' or basket.id is not null)
     and exists (select 1 from order_summary s where s.order_id = o.id and s.deleted_at is null and cast(s.totals->>'current_order_total' as numeric) > 0)
     and not exists (select 1 from order_payment_collection l
                      where l.order_id = o.id and l.deleted_at is null
                        and case when b.order_id is null
                                 then not exists (select 1 from cart_payment_collection t where t.payment_collection_id = l.payment_collection_id and t.deleted_at is null)
                                 else exists (select 1 from payment p where p.payment_collection_id = l.payment_collection_id and p.deleted_at is null) end)
   order by o.created_at`

export type LoneOrder = { id: string; display_id: number | string; created_at: Date | string; shop: string | null; kind: "copy" | "no-basket" | "no-payment"; other: number | string | null }

/** One line for staff: numbers only, never who bought. */
export function describeLone(order: LoneOrder): string {
  const where = `Order #${order.display_id} (${order.shop ?? "no shop"}, ${new Date(order.created_at).toISOString().slice(0, 16).replace("T", " ")} UTC)`
  if (order.kind === "no-payment") return `${where}: its payment was not written down. Look for the money at Paystack or Mobile Money, and don't cancel it before that.`
  if (order.kind === "no-basket") return `${where}: it has the payment of a basket that doesn't know it, so the customer can't finish. Look for the money at Paystack or Mobile Money, don't cancel it, and tell the developers.`
  const leftover = `${where}: a leftover without a basket or a payment.`
  if (order.other == null) return `${leftover} The customer has no other order from that basket. Look for the money at Paystack or Mobile Money, and don't cancel it before that.`
  return `${leftover} The customer's other order is most likely #${order.other}. If that one is right, cancel this one.`
}

/** Discord cuts a message at 1900 characters; the rest comes ten minutes later. */
const AT_ONCE = 5

/** The message about orders not told of before, or null; and the ids to remember once it has been sent. */
export function loneNews(found: LoneOrder[], told: ReadonlySet<string>): { message: string | null; told: Set<string> } {
  const fresh = found.filter((order) => !told.has(order.id))
  const now = fresh.slice(0, AT_ONCE)
  const message = now.length ? `ORDER CUT SHORT (${fresh.length}): Medusa stopped while it was being made. Don't pack it yet.\n${now.map(describeLone).join("\n")}` : null
  return { message, told: new Set(found.filter((order) => told.has(order.id) || now.includes(order)).map((order) => order.id)) }
}
