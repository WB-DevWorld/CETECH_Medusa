import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

// The Bridge's key is made and revoked only by a person signed in to Medusa Admin: never by an
// API key (not even another admin's), so a leaked key cannot mint itself a Bridge key.
// The Bridge's own key is refused here anyway by the allow-list (src/api/middlewares.ts).
export function personId(req: MedusaRequest, res: MedusaResponse): string | null {
  const auth = (req as unknown as { auth_context?: { actor_id?: string; actor_type?: string } }).auth_context
  if (auth?.actor_type !== "user" || !auth.actor_id) {
    res.status(403).json({ type: "not_allowed", message: "Only a person signed in to Medusa Admin can manage the Commerce Bridge's key." })
    return null
  }
  return auth.actor_id
}
