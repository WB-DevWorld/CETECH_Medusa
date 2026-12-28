import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { MOST, productsAsked } from "../../../lib/quantity-prices"
import { ownSteps, type Buyer } from "../../../lib/quantity-prices-run"

// GET /store/quantity-prices?ids=prod_1,prod_2&region_id=reg_... : what one piece costs this shopper at
// each amount, as the basket charges it (CM-052, issue 64). For a customer in a group these are the
// group's prices. A guest and a customer without a group get the public steps: they learn nothing that
// a basket doesn't show them, and a shop can use one address for everybody.

type Asked = MedusaRequest & { publishable_key_context: { sales_channel_ids: string[] }; auth_context?: { actor_id?: string } }

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { publishable_key_context, auth_context } = req as Asked
  const refuse = (message: string) => void res.status(400).json({ type: "invalid_data", message })
  const ids = productsAsked(req.query.ids)
  if (!ids) return refuse(`ids must be 1 to ${MOST} product ids with commas between them`)
  const { region_id } = req.query
  if (typeof region_id !== "string" || !region_id) return refuse("region_id is needed: prices depend on the region")
  const channels = publishable_key_context.sales_channel_ids
  if (channels.length !== 1) return refuse("This key belongs to several shops, so there is no one price.")

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [region] } = await query.graph({ entity: "region", fields: ["id", "currency_code"], filters: { id: region_id } })
  if (!region) return refuse(`Region with id: ${region_id} was not found`)
  const { data: [customer] } = auth_context?.actor_id
    ? await query.graph({ entity: "customer", fields: ["id", "groups.id"], filters: { id: auth_context.actor_id } })
    : { data: [] }

  const products = await ownSteps(req.scope, { currency_code: region.currency_code, region_id, sales_channel_id: channels[0], customer: customer as Buyer["customer"] }, ids)
  // One person's prices: no cache may keep them for the next.
  res.set("Cache-Control", "private, no-store").json({ currency_code: region.currency_code, products })
}
