import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { revokeBridgeKey } from "../../../../../../lib/bridge-keys"
import { personId } from "../../../../../../lib/bridge-person"

/** Revoke one of the Commerce Bridge's keys at once. Any other key is refused (404). */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const by = personId(req, res)
  if (!by) return
  const key = await revokeBridgeKey(req.scope, req.params.id, by)
  if (!key) {
    res.status(404).json({ type: "not_found", message: "That is not a live key of the Commerce Bridge." })
    return
  }
  req.scope.resolve(ContainerRegistrationKeys.LOGGER).info(`Commerce Bridge key ${key.redacted} revoked by ${by}.`)
  res.json({ key })
}
