import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

// GET /store/customers/me/groups: the names of the signed-in customer's own groups, and nothing else of
// them (CM-052, issue 64). Medusa lets only a signed-in customer reach /store/customers/me and below.
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const { data: [customer] } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "customer", fields: ["id", "groups.name"], filters: { id: req.auth_context.actor_id },
  })
  const names = (customer?.groups ?? []).flatMap((group) => group?.name ?? [])
  res.set("Cache-Control", "private, no-store").json({ groups: names.sort().map((name) => ({ name })) })
}
