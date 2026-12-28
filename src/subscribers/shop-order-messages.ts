import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { buildEvent, webhookConfig } from "../lib/bridge-webhook"
import { paystackShops, shopTopics } from "../lib/launch-checks"
import { orderFacts } from "../lib/order-facts"
import { shopOfChannel } from "../lib/paystack-reconcile"
import { messageId, readyToCollect, refundOf, SHOP_EVENTS, trackingOf, type ShopEvent } from "../lib/shop-messages"
import { OUTGOING_MODULE } from "../modules/outgoing"
import type OutgoingModuleService from "../modules/outgoing/service"
import { SHOP } from "../scripts/ghana"

// Tells CETECH's own shop that one of its orders was paid, is ready to collect, was sent, cancelled or refunded (CM-053; the
// rules are in ../lib/shop-messages.ts). order.placed has its own subscriber, ./shop-order-webhook.ts.
// Off unless the address and secret of that one are set and CETECH_ORDER_WEBHOOK_TOPICS names the message.
type Data = { id: string; fulfillment_id?: string; no_notification?: boolean }
type Found = { orderId?: string; about: string; extra?: Omit<Partial<ShopEvent>, "id" | "topic" | "order"> }

export default async function shopOrderMessages({ event: { name, data, metadata }, container }: SubscriberArgs<Data>) {
  const topic = SHOP_EVENTS[name]
  if (!webhookConfig(process.env, "CETECH_ORDER") || !shopTopics().includes(topic)) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const happened = new Date((metadata?.created_at as string | Date | undefined) ?? Date.now())
  const read = async (entity: string, fields: string[], id: string): Promise<any> => (await query.graph({ entity: entity as "order", fields, filters: { id } })).data[0]

  const quiet = data.no_notification ? { no_notification: true as const } : {}

  const find: Record<string, () => Promise<Found | null>> = {
    "order.placed": async () => {
      const order = await read("order", ["id", "payment_collections.payments.id", "payment_collections.payments.provider_id", "payment_collections.payments.captured_at"], data.id)
      const paid = (order?.payment_collections ?? []).flatMap((c: any) => c?.payments ?? []).find((p: any) => p?.provider_id === SHOP.paystackProviderId && p.captured_at)
      return paid ? { orderId: data.id, about: paid.id, extra: { payment_id: paid.id } } : null
    },
    "payment.captured": async () => {
      const payment = await read("payment", ["id", "captured_at", "payment_collection.order.id"], data.id)
      return payment?.captured_at ? { orderId: payment.payment_collection?.order?.id, about: data.id, extra: { payment_id: data.id } } : null
    },
    "payment.refunded": async () => {
      const payment = await read("payment", ["id", "refunds.id", "refunds.created_at", "payment_collection.order.id"], data.id)
      const refund = refundOf(payment?.refunds, happened)
      return refund ? { orderId: payment.payment_collection?.order?.id, about: refund.id, extra: { payment_id: data.id, refund_id: refund.id } } : null
    },
    "order.fulfillment_created": async () => {
      const id = data.fulfillment_id!
      const parcel = await read("fulfillment", ["id", "metadata", "canceled_at", "delivered_at", "order.id"], id)
      return readyToCollect(parcel) ? { orderId: parcel.order?.id, about: id, extra: { fulfillment_id: id, ...quiet } } : null
    },
    "shipment.created": async () => {
      const parcel = await read("fulfillment", ["id", "order.id", "labels.tracking_number", "labels.tracking_url"], data.id)
      return { orderId: parcel?.order?.id, about: data.id, extra: { fulfillment_id: data.id, tracking: trackingOf(parcel?.labels), ...quiet } }
    },
    "order.canceled": async () => ({ orderId: data.id, about: data.id }),
  }
  const found = await find[name]()
  if (!found?.orderId) return
  const order = await orderFacts(container, found.orderId)
  if (shopOfChannel(order.sales_channel, null, paystackShops()) !== "cetech-shop") return
  const event: ShopEvent = { ...buildEvent(topic, order, {}, happened, messageId(topic, found.about)), ...found.extra }
  await container.resolve<OutgoingModuleService>(OUTGOING_MODULE).send("shop", event)
}

export const config: SubscriberConfig = { event: Object.keys(SHOP_EVENTS) }
