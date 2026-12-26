import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, getVariantAvailability, MedusaError, Modules } from "@medusajs/framework/utils"
import { cancelOrderWorkflow } from "@medusajs/medusa/core-flows"
import { MOMO_MODULE } from "../modules/momo"
import type MomoModuleService from "../modules/momo/service"
import { anyClosedDays } from "./delivery-holidays-store"
import { holdEnds, MOMO_PROVIDER_ID, momoRefusal, type MomoRecord, type Shopper } from "./momo"

// Reading and changing manual MoMo payments (CM-033); the rules are in ./momo.ts.

export type OrderFacts = {
  id: string
  display_id: number | null
  email: string | null
  total: number
  created_at: string
  status: string
  payments: { id: string; provider_id: string; captured_at: string | null; canceled_at: string | null }[]
}

export const momoService = (scope: MedusaContainer) => scope.resolve(MOMO_MODULE) as MomoModuleService

/**
 * One change at a time for an order's MoMo payment, across all servers (CM-056): the shopper's proof,
 * the extension, staff's decision and the end of the hold. `job` must read the record again, because
 * it may have changed while it waited.
 */
export const oneAtATime = <T>(scope: MedusaContainer, orderId: string, job: () => Promise<T>) => alone(scope, `momo:order:${orderId}`, job)

/** The same for a transaction ID, so that two orders can't give it at the same moment. Only inside `oneAtATime`, never the other way round. */
export const oneOrderForId = <T>(scope: MedusaContainer, transactionId: string, job: () => Promise<T>) => alone(scope, `momo:id:${transactionId}`, job)

async function alone<T>(scope: MedusaContainer, key: string, job: () => Promise<T>): Promise<T> {
  let started = false
  try {
    return await scope.resolve(Modules.LOCKING).execute(key, () => { started = true; return job() }, { timeout: 10 })
  } catch (error) {
    if (started) throw error
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Another change to this payment is being made. Please try again in a moment.")
  }
}

/** The longest a turn waits for an answer that never comes, so that it can't be held for ever. */
const ANSWER_MS = 60_000

/**
 * A turn for one of Medusa's own buttons: it lasts until the answer is made, also when the person has
 * closed the page meanwhile, because the change goes on without them.
 */
export const turnUntilAnswered = (scope: MedusaContainer, orderId: string, res: MedusaResponse, next: () => void) =>
  oneAtATime(scope, orderId, () => new Promise<void>((resolve) => {
    const end = res.end
    const timer = setTimeout(resolve, ANSWER_MS)
    res.end = function (this: MedusaResponse, ...args: any[]) {
      clearTimeout(timer)
      resolve()
      return (end as any).apply(this, args)
    } as typeof res.end
    next()
  }))

export async function orderFacts(scope: MedusaContainer, orderId: string): Promise<OrderFacts | null> {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "email", "total", "created_at", "status", "payment_collections.payments.id", "payment_collections.payments.provider_id", "payment_collections.payments.captured_at", "payment_collections.payments.canceled_at"],
    filters: { id: orderId },
  })
  const order = data[0] as any
  if (!order) return null
  const payments = ((order.payment_collections ?? []) as any[]).flatMap((c) => c?.payments ?? []).filter(Boolean)
  return {
    id: order.id,
    display_id: order.display_id ?? null,
    email: order.email ?? null,
    total: Number(order.total?.numeric ?? order.total ?? 0),
    created_at: new Date(order.created_at).toISOString(),
    status: order.status,
    payments: payments.map((p: any) => ({ id: p.id, provider_id: p.provider_id, captured_at: p.captured_at ?? null, canceled_at: p.canceled_at ?? null })),
  }
}

/** The days without delivery that matter for a proof sent up to ten days ago: on them nobody is promised a check. */
export const shutDays = (scope: MedusaContainer) => anyClosedDays(scope, new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10))

export const paidByMomo = (order: OrderFacts) => order.payments.some((p) => p.provider_id === MOMO_PROVIDER_ID)

/** The order's MoMo record, made on first sight (the hold runs from when the order was placed). */
export async function ensureRecord(scope: MedusaContainer, order: OrderFacts): Promise<MomoRecord> {
  const service = momoService(scope)
  const [found] = await service.listMomoPayments({ order_id: order.id })
  if (found) return found as unknown as MomoRecord
  try {
    return (await service.createMomoPayments({ order_id: order.id, status: "awaiting_payment", expires_at: holdEnds(order.created_at) } as never)) as unknown as MomoRecord
  } catch {
    // Made at the same moment by the subscriber or another request.
    const [again] = await service.listMomoPayments({ order_id: order.id })
    if (again) return again as unknown as MomoRecord
    throw new Error("Could not start the MoMo payment for this order")
  }
}

/**
 * Cancels the order (its stock goes back on sale) and records why. Never an order whose money is in:
 * staff can also press Medusa's own "Capture payment" on the order, and cancelling a paid order
 * records a refund nobody sent. That payment is marked confirmed instead, and the caller is told.
 * Call it inside `oneAtATime`, with a record read there.
 */
export async function cancelHeld(scope: MedusaContainer, record: MomoRecord, status: "rejected" | "expired", by: string, reason: string | null) {
  const order = await orderFacts(scope, record.order_id)
  if (order && order.status !== "canceled" && order.payments.some((p) => p.provider_id === MOMO_PROVIDER_ID && p.captured_at)) {
    await momoService(scope).updateMomoPayments({ id: record.id, status: "confirmed", decided_at: new Date(), decided_by: by } as never)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "This payment is already captured on the order, so it is now marked confirmed. To undo the sale, refund it on the order.")
  }
  if (order && order.status !== "canceled") await cancelOrderWorkflow(scope).run({ input: { order_id: order.id, canceled_by: by } as never })
  await momoService(scope).updateMomoPayments({ id: record.id, status, decided_at: new Date(), decided_by: by, reason } as never)
}

/** The order for a shop request, when its email matches and it is paid by MoMo; otherwise answers 404. */
export async function momoOrder(req: MedusaRequest, res: MedusaResponse, email: unknown): Promise<OrderFacts | null> {
  const order = await orderFacts(req.scope, req.params.order_id)
  const same = order?.email && typeof email === "string" && email.trim().toLowerCase() === order.email.toLowerCase()
  if (!order || !same || !paidByMomo(order)) {
    res.status(404).json({ type: "not_found", message: "No MoMo payment for this order and email." })
    return null
  }
  return order
}

/**
 * Every order whose MoMo payment is neither confirmed nor cancelled. Read from the payments, not the
 * MoMo records: a record is made a moment after its order.
 */
export async function unpaidMomoOrders(scope: MedusaContainer): Promise<(Shopper & { id: string; collection: string })[]> {
  const { data: payments } = await scope.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "payment",
    fields: ["id", "payment_collection_id", "payment_collection.order.id", "payment_collection.order.status", "payment_collection.order.email", "payment_collection.order.shipping_address.phone"],
    filters: { provider_id: MOMO_PROVIDER_ID, captured_at: null, canceled_at: null } as never,
  })
  return (payments as any[])
    .map((p) => ({ order: p.payment_collection?.order, collection: p.payment_collection_id }))
    .filter(({ order }) => order && order.status !== "canceled")
    .map(({ order, collection }) => ({ id: order.id, collection, email: order.email, phone: order.shipping_address?.phone }))
}

/** Gives each unpaid MoMo order its record, if the subscriber could not (a restart, for example), so that its hold ends too. */
export async function recordMissing(scope: MedusaContainer): Promise<string[]> {
  const orders = await unpaidMomoOrders(scope)
  if (!orders.length) return []
  const known = new Set(((await momoService(scope).listMomoPayments({ order_id: orders.map((o) => o.id) } as never, { take: null, select: ["id", "order_id"] } as never)) as any[]).map((r) => r.order_id))
  const made: string[] = []
  for (const { id } of orders.filter((o) => !known.has(o.id))) {
    const order = await orderFacts(scope, id)
    if (order) { await ensureRecord(scope, order); made.push(id) }
  }
  return made
}

/** Refuses a basket that may not be paid by MoMo (CM-045; the rules are in ./momo.ts). Nothing is paid yet when this runs. */
export async function refuseMomo(scope: MedusaContainer, cartId: string): Promise<void> {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [found] } = await query.graph({
    entity: "cart",
    fields: ["id", "email", "completed_at", "payment_collection.id", "shipping_address.phone", "items.variant_id", "items.quantity"],
    filters: { id: cartId },
  })
  const cart = found as any
  if (!cart || cart.completed_at) return
  // This basket's own payment doesn't count: "place order" pressed twice gives the same order, not a refusal.
  const others = (await unpaidMomoOrders(scope)).filter((order) => order.collection !== cart.payment_collection?.id)
  const refusal = momoRefusal(cart.items ?? [], { email: cart.email, phone: cart.shipping_address?.phone }, others)
  if (refusal) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, refusal)
}

/** The products of an order that can no longer be bought in its shop, because this order holds the last pieces. */
export async function lastPiecesHeld(scope: MedusaContainer, orderId: string): Promise<string[]> {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [found] } = await query.graph({ entity: "order", fields: ["id", "sales_channel_id", "items.variant_id", "items.product_title", "items.variant.manage_inventory", "items.variant.allow_backorder"], filters: { id: orderId } })
  const order = found as any
  const items = ((order?.items ?? []) as any[]).filter((i) => i?.variant_id && i.variant?.manage_inventory && !i.variant.allow_backorder)
  if (!order?.sales_channel_id || !items.length) return []
  const left = await getVariantAvailability(query as never, { variant_ids: [...new Set(items.map((i) => i.variant_id as string))], sales_channel_id: order.sales_channel_id })
  return [...new Set(items.filter((i) => Number(left[i.variant_id]?.availability ?? 0) <= 0).map((i) => String(i.product_title)))]
}
