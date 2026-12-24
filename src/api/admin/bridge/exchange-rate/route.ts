import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { updateRegionsWorkflow } from "@medusajs/medusa/core-flows"
import { parseRate, RATE_KEY, rateChange, RateError } from "../../../../lib/daily-rate"
import { dollarRegion } from "../../../../lib/dollar-region"

// The Commerce Bridge sets the day's dollar rate from ERPNext here (CM-037). It is kept in
// metadata.cetech_rate of the dollar region, where the shops can read it. No price and no payment
// uses it. See docs/handover/SELLERS-AND-CURRENCIES.md for the fields and answers.

const off = (res: MedusaResponse) => res.status(404).json({ type: "not_found", message: "This store has no dollar region yet." })

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const region = await dollarRegion(req.scope)
  if (!region) return off(res)
  res.json({ exchange_rate: region.metadata?.[RATE_KEY] ?? null })
}

// POST /admin/bridge/exchange-rate {from: "usd", to: "ghs", rate: "12.50", date: "2026-12-24", valid_until: "2026-12-27", source}
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  let sent
  try {
    sent = parseRate(req.body, new Date().toISOString().slice(0, 10))
  } catch (e) {
    if (e instanceof RateError) return res.status(400).json({ type: "invalid_data", message: e.message })
    throw e
  }
  const region = await dollarRegion(req.scope)
  if (!region) return off(res)
  const held = region.metadata?.[RATE_KEY]
  const change = rateChange(held, sent)
  if (change === "older") return res.status(409).json({ type: "conflict", message: "Medusa already holds the rate of a later day.", exchange_rate: held })
  if (change === "new") {
    await updateRegionsWorkflow(req.scope).run({ input: { selector: { id: region.id }, update: { metadata: { ...(region.metadata ?? {}), [RATE_KEY]: sent } } } })
  }
  res.json({ exchange_rate: sent, changed: change === "new" })
}
