import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { modeOfOrder } from "../../../../../modules/matlao-paystack/checks"

// GET /store/orders/:id/payment-mode: whether an order was paid with test or real money, as one word,
// so that a shop's figures can leave test orders out (storefront request M18). The payment's own data
// holds the customer's card and email, so only the word leaves here.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [order] } = await query.graph({
    entity: "order",
    fields: ["id", "payment_collections.payments.data", "payment_collections.payments.canceled_at"],
    filters: { id: req.params.id },
  })
  if (!order) throw new MedusaError(MedusaError.Types.NOT_FOUND, `order ${req.params.id} was not found`)
  res.json({ payment_mode: modeOfOrder(order as never) })
}
