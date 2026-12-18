import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRIDGE_RULES, BRIDGE_USER_EMAIL } from "../../../lib/bridge-access"
import { findBridgeUser, liveBridgeKeys } from "../../../lib/bridge-keys"
import { personId } from "../../../lib/bridge-person"

/** The Commerce Bridge's user and live keys (never a key's value), for Settings, Commerce Bridge. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  if (!personId(req, res)) return
  const user = await findBridgeUser(req.scope)
  res.json({
    user: user ? { id: user.id, email: user.email } : null,
    email: BRIDGE_USER_EMAIL,
    keys: await liveBridgeKeys(req.scope, user?.id),
    allowed: BRIDGE_RULES.map((r) => ({ method: r.method, path: r.path.source.replace(/\\\//g, "/").replace(/^\^|\$$/g, "").replace(/\[A-Za-z0-9\]\{1,60\}/g, "…"), why: r.why })),
  })
}
