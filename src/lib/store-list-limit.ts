import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

// The longest list a shop may ask for in one request (CM-049). The most either shop asks for is 500:
// the ids that answer a search in CETECH's own shop. Everything else is 200 or fewer; Matlao asks for 100.
// A longer list is refused, not shortened: a shop that reads page after page would step over the products
// left out of a shortened page, and nobody would notice.
// This file needs no Medusa, so the tests can run it directly.

export const MOST_IN_A_LIST = 500

/** Why this `limit` is refused, or null. Read the way Medusa reads it; what is not a number, Medusa refuses itself. */
export function listRefusal(limit: unknown): string | null {
  const asked = typeof limit === "string" ? parseInt(limit) : NaN
  if (asked > MOST_IN_A_LIST) return `limit can be at most ${MOST_IN_A_LIST}. Use offset to read the next page.`
  if (asked < 0) return "limit cannot be below 0."
  return null
}

export function storeListLimit(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const refusal = listRefusal(req.query.limit)
  if (!refusal) return next()
  res.status(400).json({ type: "invalid_data", message: refusal })
}
