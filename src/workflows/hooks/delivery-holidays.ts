import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { inTime } from "../../lib/delivery-holidays"
import { daysOf, deliveryType, termsOf, withTerms } from "../../lib/delivery-promise"
import { promisingOptions } from "../../lib/delivery-holidays-store"

/**
 * An order keeps its delivery's hours and days without delivery as they stood when it was made (CM-048,
 * CM-060), so a later change can't move a day that is already promised. The Commerce Bridge reads them in
 * shipping_methods[].metadata.cetech_delivery. The customer has paid by now, so a fault here is
 * logged and never stops the order, and a slow answer holds it two seconds at most; the Bridge then
 * counts from ERPNext's list. Every choice, pickup too, also keeps its kind in `type`, so that ERPNext
 * needn't know it by a name that may change (CM-070).
 */
async function keepClosedDays(order_id: string, container: MedusaContainer) {
  const orders = container.resolve(Modules.ORDER)
  const order = await orders.retrieveOrder(order_id, { relations: ["shipping_methods", "shipping_address"] })
  const methods = (order.shipping_methods ?? []) as { id: string; shipping_option_id?: string | null; metadata?: Record<string, unknown> | null }[]
  const ids = methods.flatMap((m) => m.shipping_option_id ?? [])
  if (!ids.length) return
  const options = await container.resolve(Modules.FULFILLMENT).listShippingOptions({ id: ids }, { select: ["id"], relations: ["type"], take: ids.length, withDeleted: true } as never)
  const types = new Map(options.map((o) => [o.id, deliveryType(o.type?.code)]))
  const known = await promisingOptions(container, ids, async () => ({ channel: order.sales_channel_id, country: order.shipping_address?.country_code }))
  for (const method of methods) {
    const facts = method.shipping_option_id ? known.get(method.shipping_option_id) : undefined
    const terms = facts && termsOf(facts.code, facts.metadata, facts.set)
    const type = method.shipping_option_id ? types.get(method.shipping_option_id) : undefined
    if (terms || type) await (orders as any).updateOrderShippingMethods({ id: method.id, metadata: withTerms(method.metadata, { ...(type ? { type } : {}), ...(terms && facts ? { ...terms, ...daysOf(facts) } : {}) }) })
  }
}

/** Called by ./order-created.ts. */
export async function orderKeepsClosedDays(order_id: string, container: MedusaContainer) {
  try {
    await inTime(keepClosedDays(order_id, container))
  } catch (error) {
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`Order ${order_id} was made before its delivery hours and closed days were on it: ${(error as Error).message}`)
  }
}
