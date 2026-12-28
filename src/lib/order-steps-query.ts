import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { momoService } from "./momo-store"
import { nextStep, type NextStep } from "./order-steps"

// Reads what ./order-steps.ts judges (CM-059).

const FIELDS = ["id", "display_id", "email", "status", "total", "currency_code", "created_at", "items.quantity", "items.detail.fulfilled_quantity", "items.requires_shipping",
  "payment_collections.status", "payment_collections.payments.captured_at", "payment_collections.payments.canceled_at", "payment_collections.payments.refunds.id", "payment_collections.payments.refunds.amount", "payment_collections.payments.captures.amount",
  "fulfillments.shipped_at", "fulfillments.delivered_at", "fulfillments.canceled_at", "shipping_methods.shipping_option_id"]

export type OrderStep = { order: { id: string; display_id: number | null; email: string | null; total: number; currency_code: string; created_at: string }; next: NextStep }

/** Captured and not paid back. */
export const moneyHeld = (payments: any[]) => payments.reduce((sum, p) => sum + total(p?.captures) - total(p?.refunds), 0)
const total = (list: any[] | null | undefined) => (list ?? []).reduce((sum, x) => sum + amount(x?.amount), 0)
const amount = (v: any) => Number(v?.numeric ?? v?.value ?? v ?? 0)

export async function orderSteps(scope: MedusaContainer, filters: Record<string, unknown>, take: number): Promise<OrderStep[]> {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "order", fields: FIELDS, filters, pagination: { take, order: { created_at: "DESC" } } } as never)
  const orders = data as any[]
  if (!orders.length) return []
  const options = [...new Set(orders.flatMap((o) => (o.shipping_methods ?? []).map((m: any) => m?.shipping_option_id)).filter(Boolean))]
  const [{ data: kinds }, momos] = await Promise.all([
    options.length ? query.graph({ entity: "shipping_option", fields: ["id", "service_zone.fulfillment_set.type"], filters: { id: options } }) : Promise.resolve({ data: [] as any[] }),
    momoService(scope).listMomoPayments({ order_id: orders.map((o) => o.id) } as never, { take: null, select: ["id", "order_id", "status", "expires_at"] } as never) as Promise<any[]>,
  ])
  const pickups = new Set((kinds as any[]).filter((k) => k.service_zone?.fulfillment_set?.type === "pickup").map((k) => k.id))
  const momoOf = new Map(momos.map((m) => [m.order_id, m]))
  return orders.map((o) => {
    const payments = (o.payment_collections ?? []).flatMap((c: any) => c?.payments ?? []).filter((p: any) => p && !p.canceled_at)
    const methods = o.shipping_methods ?? []
    return {
      order: { id: o.id, display_id: o.display_id ?? null, email: o.email ?? null, total: amount(o.total), currency_code: o.currency_code, created_at: new Date(o.created_at).toISOString() },
      next: nextStep({
        status: o.status,
        paid: payments.length > 0 && payments.every((p: any) => p.captured_at),
        refunded: payments.some((p: any) => (p.refunds ?? []).length > 0),
        held: moneyHeld(payments),
        currency: o.currency_code,
        pickup: methods.length > 0 && methods.every((m: any) => pickups.has(m?.shipping_option_id)),
        momo: momoOf.get(o.id) ?? null,
        parcels: (o.fulfillments ?? []).filter((f: any) => f && !f.canceled_at).map((f: any) => ({ shipped: !!f.shipped_at, delivered: !!f.delivered_at })),
        all_packed: (o.items ?? []).length > 0 && o.items.every((i: any) => amount(i.detail?.fulfilled_quantity) >= amount(i.quantity)),
      }),
    }
  })
}
