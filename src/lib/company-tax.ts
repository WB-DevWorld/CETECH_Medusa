import type { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { GHANA_TAX } from "./ghana-tax"
import type { SellerTaxRate } from "./sellers"
import {
  companyOf, companyOfRateCode, companyRateCode, planRules, sameStored, storedOf, totalRate,
  type TaxLinesBody, type Wanted,
} from "./company-tax-plan"

const COUNTRY = "gh"

async function ghanaRegion(container: MedusaContainer) {
  const regions = await container.resolve(Modules.TAX).listTaxRegions({ country_code: COUNTRY })
  const region = regions.find((r) => !r.province_code)
  if (!region) throw new Error("No Ghana tax region: run the seed first.")
  return region
}

/** Every company rate in the Ghana region (set by the Bridge), by company short word. */
export async function companyRates(container: MedusaContainer) {
  const region = await ghanaRegion(container)
  const rates = await container.resolve(Modules.TAX).listTaxRates({ tax_region_id: region.id }, { relations: ["rules"], take: 1000 })
  const byCompany = new Map<string, any>()
  for (const r of rates) {
    const company = companyOfRateCode(r.code)
    if (company) byCompany.set(company, r)
  }
  return { region, byCompany }
}

/**
 * The tax rate of each basket or order line that has its own seller (CM-037), by line id. A seller
 * the Bridge has not sent lines for gets the Ghana default, as a product of such a company does.
 */
export async function sellerTaxRates(container: MedusaContainer, companyByLine: Record<string, string>): Promise<Record<string, SellerTaxRate>> {
  const lines = Object.entries(companyByLine)
  if (!lines.length) return {}
  const { region, byCompany } = await companyRates(container)
  const pick = (r: any): SellerTaxRate => ({ id: r.id, code: r.code, name: r.name, rate: Number(r.rate), metadata: r.metadata ?? null })
  let fallback: SellerTaxRate | null = null
  if (lines.some(([, company]) => !byCompany.has(company))) {
    const [rate] = await container.resolve(Modules.TAX).listTaxRates({ tax_region_id: region.id, is_default: true } as never)
    if (rate) fallback = pick(rate)
  }
  const out: Record<string, SellerTaxRate> = {}
  for (const [line, company] of lines) {
    const rate = byCompany.has(company) ? pick(byCompany.get(company)) : fallback
    if (rate) out[line] = rate
  }
  return out
}

/** Products and delivery options of one company (metadata.company), as tax rule targets. */
async function targetsOf(container: MedusaContainer, company: string): Promise<Wanted[]> {
  const products = container.resolve(Modules.PRODUCT)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const wanted: Wanted[] = []
  for (let skip = 0; ; skip += 500) {
    const page = await products.listProducts({}, { select: ["id", "metadata"], take: 500, skip })
    for (const p of page) if (companyOf(p.metadata) === company) wanted.push({ reference: "product", reference_id: p.id })
    if (page.length < 500) break
  }
  const options = await fulfillment.listShippingOptions({}, { select: ["id", "metadata"], take: 1000 })
  for (const o of options) if (companyOf(o.metadata) === company) wanted.push({ reference: "shipping_option", reference_id: o.id })
  return wanted
}

/** What Medusa holds for one company, as the Bridge reads it back. */
export function viewOf(company: string, rate: any | undefined) {
  if (!rate) {
    return {
      company, set_by_bridge: false, enabled: true, included_in_price: true,
      lines: GHANA_TAX.parts.map((p) => ({ ...p })), total_rate: GHANA_TAX.rate, source: null,
      products: 0, delivery_options: 0, updated_at: null,
    }
  }
  const m = rate.metadata ?? {}
  const rules = (rate.rules ?? []) as { reference: string }[]
  return {
    company, set_by_bridge: true, enabled: m.enabled === true, included_in_price: true,
    lines: m.lines ?? [], total_rate: Number(rate.rate), source: m.source ?? null,
    products: rules.filter((r) => r.reference === "product").length,
    delivery_options: rules.filter((r) => r.reference === "shipping_option").length,
    updated_at: m.updated_at ?? null,
  }
}

/**
 * Sets one company's tax lines as the Bridge sent them from ERPNext. Sending the same body again
 * changes nothing (only the rules are brought up to date with the company's products and delivery
 * options). Open baskets keep their lines until they change; placed orders never change.
 */
export async function setCompanyTaxLines(container: MedusaContainer, body: TaxLinesBody) {
  const taxes = container.resolve(Modules.TAX)
  const { region, byCompany } = await companyRates(container)
  const stored = storedOf(body)
  const rate = totalRate(body)
  let current = byCompany.get(body.company)
  let changed = false
  if (!current) {
    const [made] = await taxes.createTaxRates([{
      tax_region_id: region.id, code: companyRateCode(body.company), name: `${body.company}: tax from ERPNext`, rate,
      metadata: { ...stored, updated_at: new Date().toISOString() },
    }])
    current = { ...made, rules: [] }
    changed = true
  } else if (!sameStored(current.metadata, stored) || Number(current.rate) !== rate) {
    current = { ...(await taxes.updateTaxRates(current.id, { rate, metadata: { ...stored, updated_at: new Date().toISOString() } })), rules: current.rules }
    changed = true
  }
  const { add, remove } = planRules(current.rules ?? [], await targetsOf(container, body.company))
  if (remove.length) await taxes.deleteTaxRateRules(remove)
  if (add.length) await taxes.createTaxRateRules(add.map((w) => ({ ...w, tax_rate_id: current.id })))
  const [after] = await taxes.listTaxRates({ id: current.id }, { relations: ["rules"] })
  return { changed: changed || add.length + remove.length > 0, tax_lines: viewOf(body.company, after) }
}

/** What Medusa holds for every company (or one). Companies the Bridge has not set show the default. */
export async function getCompanyTaxLines(container: MedusaContainer, companies: string[], only?: string) {
  const { byCompany } = await companyRates(container)
  const all = [...new Set([...companies, ...byCompany.keys()])].filter((c) => !only || c === only)
  return all.map((c) => viewOf(c, byCompany.get(c)))
}

/**
 * Keeps one product in step: it goes on its company's rate if the Bridge has set one, and
 * comes off any other company's rate. Called when the Bridge makes or changes a product.
 */
export async function syncTarget(container: MedusaContainer, target: Wanted, company: string | null) {
  const taxes = container.resolve(Modules.TAX)
  const { byCompany } = await companyRates(container)
  for (const [code, rate] of byCompany) {
    const rule = (rate.rules ?? []).find((r: any) => r.reference === target.reference && r.reference_id === target.reference_id)
    if (code === company && !rule) await taxes.createTaxRateRules([{ ...target, tax_rate_id: rate.id }])
    if (code !== company && rule) await taxes.deleteTaxRateRules([rule.id])
  }
}
