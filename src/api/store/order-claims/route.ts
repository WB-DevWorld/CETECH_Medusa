import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { claimOf, type ClaimedOrder } from "../../../lib/order-claim"
import { parseShopChannels, parseShopKeys, readClaimNote } from "../../../lib/shop-sign-in"
import { claimOrderWorkflow } from "../../../workflows/claim-order"

// POST /store/order-claims {note}: puts a guest's order into the account the guest made later (CM-058,
// docs/handover/SHOP-SIGN-IN.md). Only a shop's server may ask, with a signed note that names the person
// and the order; a customer's token is not looked at. The same note again gets the same answer. Every
// refusal about the order is one and the same 404.
export async function POST(req: MedusaRequest<{ note?: unknown } | undefined>, res: MedusaResponse) {
  res.setHeader("cache-control", "no-store")
  const setting = process.env.SHOP_SIGN_IN_KEYS?.trim()
  if (!setting) return void res.status(503).json({ type: "unavailable", message: "Putting an order into an account is not switched on." })
  const note = readClaimNote(req.body?.note, parseShopKeys(setting))
  if (!note) return void res.status(401).json({ type: "unauthorized", message: "Unauthorized" })
  const channels = parseShopChannels(setting).get(note.shop) ?? []
  if (!channels.length) return void res.status(503).json({ type: "unavailable", message: "Putting an order into an account is not switched on for this shop." })

  // Looked at before the order, so this answer says nothing about it.
  const [identity] = await req.scope.resolve(Modules.AUTH).listProviderIdentities({ provider: "shop", entity_id: note.person }, { relations: ["auth_identity"] })
  const customerId = identity?.auth_identity?.app_metadata?.customer_id
  if (typeof customerId !== "string") return void res.status(409).json({ type: "no_customer", message: "This person has no customer record yet. Make it first (POST /store/customers)." })

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  // One at a time for each order, across all servers, so that two people can't both be told it is theirs.
  const answer = await req.scope.resolve(Modules.LOCKING).execute(`order-claim:${note.order}`, async () => {
    const { data: [order] } = await query.graph({
      entity: "order",
      fields: ["id", "email", "created_at", "sales_channel_id", "is_draft_order", "customer.id", "customer.has_account"],
      filters: { id: note.order },
    })
    const found = order as unknown as ClaimedOrder | undefined
    const verdict = claimOf(found, customerId, note, channels)
    if (verdict === "take") {
      await claimOrderWorkflow(req.scope).run({ input: { order_id: note.order, guest_id: found!.customer!.id, customer_id: customerId, shop: note.shop } })
    }
    return verdict
  }, { timeout: 10 })

  if (answer === "no") return void res.status(404).json({ type: "not_found", message: "This order can't be put into the account." })
  res.json({ order_id: note.order })
}
