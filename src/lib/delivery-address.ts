// The body of POST /store/carts/:id/delivery-address (CM-037). Pure, so the tests run it directly.

export const ADDRESS_FIELDS = ["first_name", "last_name", "company", "address_1", "address_2", "city", "province", "postal_code", "phone"] as const
export class AddressError extends Error {}
export type DeliveryAddress = Partial<Record<(typeof ADDRESS_FIELDS)[number], string | null>> & { country_code: string }

/** The whole new address: a field left out is empty, so no part of an old address in another country stays. */
export function parseAddress(body: unknown): DeliveryAddress {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AddressError("The body must be a JSON object with the address.")
  const b = body as Record<string, unknown>
  const unknown = Object.keys(b).filter((k) => k !== "country_code" && !(ADDRESS_FIELDS as readonly string[]).includes(k))
  if (unknown.length) throw new AddressError(`Unknown field(s): ${unknown.join(", ")}.`)
  const country = typeof b.country_code === "string" ? b.country_code.trim().toLowerCase() : ""
  if (!/^[a-z]{2}$/.test(country)) throw new AddressError("country_code must be a country's two letters, such as gh.")
  const address = { country_code: country } as DeliveryAddress
  for (const key of ADDRESS_FIELDS) {
    const value = b[key]
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > 300)) throw new AddressError(`${key} must be text of at most 300 characters.`)
    address[key] = typeof value === "string" ? value.trim() || null : null
  }
  return address
}

/** Dollars are for customers outside Ghana (owner, 25 December 2026): there, the same goods sell in cedis. */
export const DOLLARS_OUTSIDE_GHANA = "Dollars are for customers outside Ghana. For an address in Ghana, start a new basket in cedis."
export function dollarsInGhana(currency: string | null | undefined, ...countries: (string | null | undefined)[]): boolean {
  return currency?.toLowerCase() === "usd" && countries.some((c) => c?.toLowerCase() === "gh")
}
