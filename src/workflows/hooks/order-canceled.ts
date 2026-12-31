import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError, Modules, PaymentCollectionStatus } from "@medusajs/framework/utils"
import { cancelOrderWorkflow } from "@medusajs/medusa/core-flows"
import { notice, sendAlert } from "../../lib/alerts"
import { CANCELLED_BY_SHOP } from "../../lib/momo"
import { momoService } from "../../lib/momo-store"
import { moneyHeld } from "../../lib/order-steps-query"

// What must be true when an order is cancelled (CM-068). Medusa takes one handler for each hook.

/**
 * An order is cancelled only with its money paid back. An error here undoes the whole cancellation: the
 * order stays open, its pieces stay reserved, and no message about it goes out.
 */
async function paidBack(orderId: string, container: MedusaContainer) {
  const { data: [found] } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "order",
    fields: ["id", "display_id", "currency_code", "payment_collections.id", "payment_collections.amount", "payment_collections.captured_amount", "payment_collections.payments.captures.amount", "payment_collections.payments.refunds.amount"],
    filters: { id: orderId },
  })
  const order = found as any
  const held = moneyHeld((order?.payment_collections ?? []).flatMap((c: any) => c?.payments ?? []))
  if (held <= 0.005) return
  // Medusa's undo doesn't set this status back (read in 2.24.3).
  for (const c of order.payment_collections.filter((c: any) => Number(c?.captured_amount) > 0)) {
    const status = Number(c.captured_amount) >= Number(c.amount) - 0.005 ? PaymentCollectionStatus.COMPLETED : PaymentCollectionStatus.AUTHORIZED
    await container.resolve(Modules.PAYMENT).updatePaymentCollections(c.id, { status } as never)
  }
  const money = `${String(order.currency_code).toUpperCase()} ${held.toFixed(2)}`
  void sendAlert(process.env.ALERT_WEBHOOK_URL, notice(`Order ${order.display_id} is NOT cancelled: the refund of ${money} was not confirmed. Look for it in the Paystack dashboard, then cancel the order again.`, `/orders/${orderId}`))
  throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `The refund of ${money} was not confirmed, so the order is not cancelled. Look in the Paystack dashboard: is there enough balance, and is the refund there already? Then cancel the order again. A refund that is there is not made twice.`)
}

/** Ends the Mobile Money payment of a cancelled order, for the customer's page and staff's list. */
async function momoStops(orderId: string, container: MedusaContainer) {
  const service = momoService(container)
  const [record] = await service.listMomoPayments({ order_id: orderId, status: ["awaiting_payment", "submitted"] } as never)
  // When a rejection or the end of the time cancels the order, that writes its own end over this one (cancelHeld).
  if (record) await service.updateMomoPayments({ id: record.id, status: "rejected", decided_at: new Date(), ...(!record.decided_by && { reason: CANCELLED_BY_SHOP }) } as never)
}

cancelOrderWorkflow.hooks.orderCanceled(async ({ order }, { container }) => {
  await paidBack(order.id, container)
  await momoStops(order.id, container).catch((error: Error) =>
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`Order ${order.id} is cancelled, but its Mobile Money payment still shows as waiting: ${error.message}`))
})
