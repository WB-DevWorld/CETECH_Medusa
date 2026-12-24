import { addShippingMethodToCartWorkflow } from "@medusajs/medusa/core-flows"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { outsideAreaMessage } from "../../lib/delivery-area"

// CM-042: same-day and next-day delivery are refused for an address in another region than Greater
// Accra. Checked when the choice is made, and again when a payment starts (deliveryStillFits in
// src/api/middlewares.ts), because the address can change in between. Not at completion: by then the
// customer may already have paid.
addShippingMethodToCartWorkflow.hooks.validate(async ({ input, cart }, { container }) => {
  const region = (cart as { shipping_address?: { province?: string | null } | null }).shipping_address?.province
  const ids = ((input as { options?: { id: string }[] }).options ?? []).map((o) => o.id)
  if (!region || !ids.length) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "shipping_option", fields: ["id", "type.code"], filters: { id: ids } })
  for (const option of data as { type?: { code?: string } | null }[]) {
    const message = outsideAreaMessage(option.type?.code, region)
    if (message) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, message)
  }
})
