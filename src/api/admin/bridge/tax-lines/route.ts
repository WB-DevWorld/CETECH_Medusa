import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getCompanyTaxLines, setCompanyTaxLines } from "../../../../lib/company-tax"
import { parseTaxLines, TaxLinesError } from "../../../../lib/company-tax-plan"
import { channelCompanies } from "../../../../scripts/company"

// The Commerce Bridge sets each company's tax lines from ERPNext here (ERPNext is the only source
// of tax; Medusa has no switch of its own). See docs/handover/GHANA-TAX.md for the fields and answers.

async function known(req: MedusaRequest) {
  return [...new Set(Object.values(await channelCompanies(req.scope)).flat())]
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
