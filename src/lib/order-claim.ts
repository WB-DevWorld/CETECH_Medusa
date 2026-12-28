// When a guest's order may go into an account made later (CM-058, docs/handover/SHOP-SIGN-IN.md).
// The rules only, without Medusa, so the tests can run them directly; the address is
// src/api/store/order-claims/route.ts.
import type { ClaimNote } from "./shop-sign-in"

/** How long after an order the shop's word is enough that the same browser made it. */
export const FRESH_MINUTES = 60

export type ClaimedOrder = {
  email?: string | null
  created_at: string | Date
  sales_channel_id?: string | null
  is_draft_order?: boolean | null
  customer?: { id: string; has_account?: boolean | null } | null
}

const plain = (email: string | null | undefined) => email?.trim().toLowerCase() || null

/**
 * "take": the order may go to this customer. "done": it is theirs already. "no": anything else, without
 * the reason, because the answer must not tell which orders exist or whose they are.
 */
export function claimOf(order: ClaimedOrder | null | undefined, customerId: string, note: ClaimNote, channels: string[], now = Date.now()): "take" | "done" | "no" {
  if (!order || order.is_draft_order || !order.sales_channel_id || !channels.includes(order.sales_channel_id)) return "no"
  if (!order.customer) return "no"
  if (order.customer.id === customerId) return "done"
  if (order.customer.has_account !== false) return "no"
  const proved = note.email !== null
    ? plain(note.email) === plain(order.email)
    : now - new Date(order.created_at).getTime() <= FRESH_MINUTES * 60_000
  return proved ? "take" : "no"
}
