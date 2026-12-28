import type { MedusaContainer } from "@medusajs/framework/types"
import { getOrderDetailWorkflow } from "@medusajs/medusa/core-flows"
import type { OrderFacts } from "./bridge-webhook"

/**
 * What our messages say about an order. Read through Medusa's own workflow, because only that one works out
 * `payment_status` and `fulfillment_status`: a plain query answers null for both (2.24.3).
 */
export async function orderFacts(container: MedusaContainer, orderId: string) {
  const { result } = await getOrderDetailWorkflow(container).run({
    input: { order_id: orderId, fields: ["id", "display_id", "status", "sales_channel_id", "currency_code", "created_at", "updated_at", "canceled_at", "sales_channel.id", "sales_channel.name"] },
  })
  return result as unknown as OrderFacts & { sales_channel?: { id: string; name: string } | null }
}
