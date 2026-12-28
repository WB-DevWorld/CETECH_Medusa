import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { closedAt, PROOF_KEEP_DAYS, proofIsOld, type ClosingFacts } from "../lib/momo"
import { momoService } from "../lib/momo-store"

// CM-039: once a day, a MoMo screenshot whose order was closed 90 days ago is deleted. Only the
// picture goes: the transaction ID, staff's decision and the order stay. An open order keeps its picture.
const PAGE = 200

export default async function momoProofCleanup(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const service = momoService(container)
  const before = new Date(Date.now() - PROOF_KEEP_DAYS * 24 * 60 * 60_000)
  let deleted = 0
  let open = 0
  // By id, so deleting a picture never makes the next page skip a record.
  for (let after = ""; ; ) {
    const records = (await service.listMomoPayments(
      { id: { $gt: after }, proof_type: { $ne: null }, decided_at: { $lte: before } } as never,
      { take: PAGE, order: { id: "ASC" }, select: ["id", "order_id", "status", "decided_at"] } as never
    )) as any[]
    if (!records.length) break
    after = records[records.length - 1].id
    const { data } = await query.graph({
      entity: "order",
      fields: ["id", "status", "canceled_at", "updated_at", "payment_collections.payments.captures.amount", "payment_collections.payments.refunds.amount", "payment_collections.payments.refunds.created_at"],
      filters: { id: records.map((r) => r.order_id) },
    })
    const orders = new Map((data as any[]).map((o) => [o.id, facts(o)]))
    for (const record of records) {
      const closed = closedAt(record, orders.get(record.order_id) ?? null)
      if (!closed) open++
      if (!proofIsOld(closed)) continue
      await service.updateMomoPayments({ id: record.id, proof: null, proof_type: null } as never)
      deleted++
    }
  }
  if (deleted) logger.info(`momo-proof-cleanup: ${deleted} screenshot(s) deleted, ${PROOF_KEEP_DAYS} days after their orders closed`)
  if (open) logger.warn(`momo-proof-cleanup: ${open} order(s) decided over ${PROOF_KEEP_DAYS} days ago are still open, so their screenshots stay; complete the orders in Medusa Admin`)
}

const amount = (x: any) => Number(x?.amount?.numeric ?? x?.amount ?? 0)

function facts(order: any): ClosingFacts {
  const payments = ((order.payment_collections ?? []) as any[]).flatMap((c) => c?.payments ?? []).filter(Boolean)
  return {
    status: order.status,
    canceled_at: order.canceled_at,
    updated_at: order.updated_at,
    paid: payments.flatMap((p) => p.captures ?? []).reduce((sum, c) => sum + amount(c), 0),
    refunds: payments.flatMap((p) => p.refunds ?? []).map((r) => ({ amount: amount(r), created_at: r.created_at })),
  }
}

export const config = { name: "momo-proof-cleanup", schedule: "20 3 * * *" }
