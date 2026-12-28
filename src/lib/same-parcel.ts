// Whether a parcel that is asked for is on the order already (CM-068). Pure, so the tests run it directly.

export type Parcel = { location_id?: string | null; metadata?: Record<string, unknown> | null; items?: { id: string; quantity: number }[] } | undefined
export type PackedParcel = { location_id?: string | null; canceled_at?: unknown; metadata?: Record<string, unknown> | null; items?: ({ line_item_id?: string | null; quantity: unknown } | null)[] | null } | null

const pieces = (items: { id?: string | null; quantity: unknown }[]) => items.map((i) => `${i.id} ${Number(i.quantity)}`).sort().join()

/**
 * The same Delivery Note alone is not enough: one note can be packed as two parcels, from two places or with
 * different lines.
 */
export function alreadyPacked(asked: Parcel, parcels: PackedParcel[]): boolean {
  const note = asked?.metadata?.erpnext_delivery_note
  if (!asked || !note) return false
  return parcels.some((p) => p && !p.canceled_at && p.metadata?.erpnext_delivery_note === note
    && (!asked.location_id || p.location_id === asked.location_id)
    && pieces((p.items ?? []).filter((i) => !!i).map((i) => ({ id: i.line_item_id, quantity: i.quantity }))) === pieces(asked.items ?? []))
}
