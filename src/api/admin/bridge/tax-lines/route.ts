import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { getCompanyTaxLines, setCompanyTaxLines } from "../../../../lib/company-tax"
import { companyOf, parseTaxLines, TaxLinesError } from "../../../../lib/company-tax-plan"
import { channelCompanies } from "../../../../scripts/company"

// The Commerce Bridge sets each company's tax lines from ERPNext here (ERPNext is the only source
// of tax; Medusa has no switch of its own). See docs/handover/GHANA-TAX.md for the fields and answers.

// The companies of the channels setting, and every company with a stock location here: Intl Buyers
// Company sells by currency (CM-036) and may be in no channel's setting.
async function known(req: MedusaRequest) {
  const locations = await req.scope.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { select: ["id", "metadata"], take: 1000 })
  return [...new Set([...Object.values(await channelCompanies(req.scope)).flat(), ...locations.map((l) => companyOf(l.metadata)).filter((c): c is string => !!c)])]
}

// GET /admin/bridge/tax-lines[?company=cetech]
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const companies = await known(req)
  const only = typeof req.query.company === "string" ? req.query.company.trim().toLowerCase() : undefined
  if (only && !companies.includes(only)) {
    return res.status(404).json({ type: "not_found", message: `company "${only}" is not in the store's channel_companies (${companies.join(", ")}).` })
  }
  res.json({ tax_lines: await getCompanyTaxLines(req.scope, companies, only) })
}

// POST /admin/bridge/tax-lines {company, enabled, included_in_price, lines, source}
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  let body
  try {
    body = parseTaxLines(req.body, await known(req))
  } catch (e) {
    if (e instanceof TaxLinesError) return res.status(400).json({ type: "invalid_data", message: e.message })
    throw e
  }
  res.json(await setCompanyTaxLines(req.scope, body))
}
