import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { DeliverySettingsError, parseDeliverySettings, type DeliverySettings } from "../../../../lib/delivery-promise"
import { forgetSettings, holidayLists, keepSettings } from "../../../../lib/delivery-holidays-store"

// The Commerce Bridge sends each company's delivery days and hours from ERPNext here (CM-064). For a shop
// connected to ERPNext, ERPNext's administrators have the final say (the owner, 26 Dec 2026). Nothing here ever
// stops an order or a payment: a document that is refused leaves the last good one in force.

/** A document from the future would shut out every right one after it, so only a small difference between clocks is let through. */
const CLOCKS_DIFFER_MS = 10 * 60_000

const refused = (res: MedusaResponse, type: string, message: string) => void res.status(400).json({ type, message })

// GET /admin/bridge/delivery-settings: what Medusa holds for each company, null where ERPNext sent nothing yet.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json({ delivery_settings: (await holidayLists(req.scope)).map(({ company, erpnext }) => ({ company, settings: erpnext })) })
}

// POST /admin/bridge/delivery-settings {version, company, as_of, channels}
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  let settings: DeliverySettings
  try {
    settings = parseDeliverySettings(req.body)
  } catch (error) {
    if (error instanceof DeliverySettingsError) return refused(res, error.type, error.message)
    throw error
  }
  if (Date.parse(settings.as_of) > Date.now() + CLOCKS_DIFFER_MS) return refused(res, "as_of_in_future", `as_of ${settings.as_of} is later than now.`)
  if (!(await holidayLists(req.scope)).some((c) => c.company === settings.company)) return refused(res, "unknown_company", `No selling company "${settings.company}".`)
  res.json({ company: settings.company, ...(await keepSettings(req.scope, settings)) })
}

// DELETE /admin/bridge/delivery-settings?company=cb: back to the shop's own list and the usual hours.
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const company = String(req.query.company ?? "")
  if (!(await holidayLists(req.scope)).some((c) => c.company === company)) return refused(res, "unknown_company", `No selling company "${company}".`)
  await forgetSettings(req.scope, company)
  res.json({ company, settings: null })
}
