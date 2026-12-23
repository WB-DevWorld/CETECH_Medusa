import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { newBridgeKey } from "../../../../lib/bridge-keys"
import { personId } from "../../../../lib/bridge-person"

/** A new secret key for the Commerce Bridge's user. Its value is in this answer only. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const by = personId(req, res)
  if (!by) return
  const { key, token, userMade } = await newBridgeKey(req.scope)
  req.scope.resolve(ContainerRegistrationKeys.LOGGER).info(`Commerce Bridge key ${key.redacted} made by ${by}${userMade ? " (and the Bridge's user)" : ""}.`)
  res.setHeader("Cache-Control", "no-store")
  res.status(201).json({ key, token })
}
