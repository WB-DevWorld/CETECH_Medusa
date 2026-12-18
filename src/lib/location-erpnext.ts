// The ERPNext names a stock location carries for the Commerce Bridge (see
// src/scripts/set-location-erpnext.ts). Pure, so the tests can run it directly.

export const ERPNEXT_KEYS = {
  ERPNEXT_COMPANY: "erpnext_company",
  ERPNEXT_WAREHOUSE: "erpnext_warehouse",
  ERPNEXT_COST_CENTER: "erpnext_cost_center",
  ERPNEXT_TAX_ACCOUNT: "erpnext_tax_account",
  ERPNEXT_DELIVERY_ACCOUNT: "erpnext_delivery_account",
} as const

const REQUIRED = ["ERPNEXT_COMPANY", "ERPNEXT_WAREHOUSE", "ERPNEXT_COST_CENTER"] as const

/** The location's new metadata and which keys change. Throws when a required name is missing. */
export function erpnextMetadataUpdate(current: unknown, env: Record<string, string | undefined>): { metadata: Record<string, unknown>; changed: string[] } {
  const missing = REQUIRED.filter((k) => !env[k]?.trim())
  if (missing.length) throw new Error(`Give ${missing.join(", ")}. Nothing changed.`)
  const before = current && typeof current === "object" ? (current as Record<string, unknown>) : {}
  const metadata: Record<string, unknown> = { ...before }
  for (const [name, key] of Object.entries(ERPNEXT_KEYS)) {
    const value = env[name]?.trim()
    if (value) metadata[key] = value
  }
  if (env.CONFIRMED === "yes" && "placeholder" in metadata) metadata.placeholder = false
  const changed = Object.keys(metadata).filter((k) => metadata[k] !== before[k])
  return { metadata, changed }
}
