// Pure helper: the countries a product may be sold to; no Medusa imports, so tests run it directly.
// The PIM holds the rule and Medusa only compares (P7 of the product agreement, CETECH-ERPNext issue 157).

type Metadata = Record<string, unknown> | null | undefined
export type SoldWhereVariant = { id: string; metadata?: Metadata; product?: { title?: string | null; metadata?: Metadata } | null }

const codes = (value: unknown) => (Array.isArray(value) ? value.map((c) => String(c).trim().toLowerCase()) : null)

/**
 * `cetech_countries`: `{"only": ["gh"]}` or `{"not": ["us"]}`. The version's rule replaces the product's.
 * No rule means everywhere. A rule that can't be read refuses the sale: guessing could break a law.
 */
export function maySell(variant: SoldWhereVariant, country: string | null | undefined): boolean {
  const rule = variant.metadata?.cetech_countries ?? variant.product?.metadata?.cetech_countries
  if (rule === null || rule === undefined || rule === "") return true
  const { only, not } = rule as { only?: unknown; not?: unknown }
  const [allowed, barred] = [codes(only), codes(not)]
  if (!country || (!allowed && !barred)) return false
  const here = country.toLowerCase()
  return (!allowed || allowed.includes(here)) && !barred?.includes(here)
}

/** The refusal for a basket that goes to `country`, or null when all of it may be sold there. */
export function notSoldThere(variants: SoldWhereVariant[], country: string | null | undefined): { code: string; message: string } | null {
  const barred = variants.filter((v) => !maySell(v, country))
  if (!barred.length) return null
  const names = [...new Set(barred.map((v) => (v.product?.title?.trim() ? `"${v.product.title.trim()}"` : "an item in your basket")))].join(", ")
  return country
    ? { code: "not_sold_to_country", message: `Not sold to the country of your address: ${names}. Remove it from your basket to continue.` }
    : { code: "country_needed", message: `Add your address first: ${names} is not sold in every country.` }
}
