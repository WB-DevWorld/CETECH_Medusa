// The production readiness check (src/scripts/launch-readiness.ts): what the database must hold
// before the shop takes real money. The script only reads; this file only judges, so the tests
// can run it directly. Used by the go/no-go list in docs/handover/GO-NO-GO-AND-ROLLBACK.md.

import type { LaunchCheck } from "./launch-checks"

export type Facts = {
  /** launchCheck(process.env), from ./launch-checks.ts */
  settings: LaunchCheck
  region: { name: string; currency: string; providers: string[] } | null
  locations: { name: string; metadata: Record<string, unknown> | null }[]
  products: { handle: string; status: string; metadata: Record<string, unknown> | null }[]
  matlaoKey: boolean
  bridgeUser: boolean
  bridgeKeys: number
  adminEmails: string[]
  /** How many of them sign in with a password alone, and live keys made by people who left (CM-067). */
  staffWithoutSecondStep?: number
  keysOfFormerStaff?: string[]
  channelCompanies: boolean
  /** Entries of PAYSTACK_SHOPS that name Matlao's or CETECH's own channel (CM-051). */
  ownChannelListed: string[]
  /** The Ghana tax region's provider and the companies whose tax ERPNext has switched off (src/lib/company-tax.ts). */
  tax?: { provider: string | null; offCompanies: string[] }
}

export type Readiness = { ready: boolean; problems: string[]; warnings: string[]; passed: string[] }

const PAYSTACK = "pp_matlao-paystack_paystack"
const MANUAL = "pp_system_default"

export function isTestProduct(p: { handle: string; metadata: Record<string, unknown> | null }): boolean {
  return p.handle.startsWith("sample-") || p.handle.startsWith("smoke-") || p.metadata?.smoke_test === true || p.metadata?.sample === true
}

export function judgeReadiness(f: Facts): Readiness {
  const problems: string[] = []
  const warnings: string[] = []
  const passed: string[] = []
  const pass = (ok: boolean, good: string, bad: string, soft = false) => (ok ? passed.push(good) : (soft ? warnings : problems).push(bad))

  const settings = f.settings
  pass(settings.production, "MEDUSA_ENV is production", "MEDUSA_ENV is not production: run this on the production server")
  problems.push(...settings.problems)
  warnings.push(...settings.warnings)

  pass(!!f.region && f.region.currency === "ghs", "Ghana region in cedis", "No Ghana region in cedis: run the seed")
  if (f.region) {
    pass(f.region.providers.includes(PAYSTACK), "Paystack is offered in the Ghana region", "Paystack is not offered in the Ghana region: type the key, redeploy, run the seed again")
    pass(!f.region.providers.includes(MANUAL), "The simulated (manual) payment is not offered", "The simulated (manual) payment provider is offered: remove pp_system_default from the Ghana region in Medusa Admin")
  }
  if (f.tax) {
    pass(f.tax.provider === "tp_ghana_ghana", "Ghana tax shows VAT, NHIL and GETFund (tp_ghana_ghana)", `The Ghana tax region uses ${f.tax.provider ?? "no provider"}, not tp_ghana_ghana: run the seed again`)
    pass(f.tax.offCompanies.length === 0, "Every company charges VAT, NHIL and GETFund", `Tax is switched OFF for: ${f.tax.offCompanies.join(", ")} (set from ERPNext by the Bridge; check that this is meant)`, true)
  }
  pass(!f.ownChannelListed.length, "PAYSTACK_SHOPS lists only other brands' channels", `PAYSTACK_SHOPS names a shop that has its own settings: ${f.ownChannelListed.join(", ")}. Its customers would return to the other brand's page`)
  pass(f.channelCompanies, "Sales channels know their companies", "store.metadata.channel_companies is missing: run the seed")
  pass(f.matlaoKey, `The "Matlao API" publishable key exists`, `No "Matlao API" publishable key: run the seed`)
  pass(f.bridgeUser && f.bridgeKeys > 0, "The Commerce Bridge has its user and a live key", "The Commerce Bridge has no live key: make one (Settings, Commerce Bridge) and type it into the Bridge", false)

  const testProducts = f.products.filter(isTestProduct)
  pass(testProducts.length === 0, "No sample or smoke-test products", `Sample or smoke-test products are in the database: ${testProducts.map((p) => p.handle).join(", ")}`)
  const published = f.products.filter((p) => p.status === "published" && !isTestProduct(p))
  // Matlao's plans (CM-032) come from a script, not the Bridge, and are not on the shop's shelf.
  const forSale = published.filter((p) => p.metadata?.matlao_plan !== true)
  pass(forSale.length > 0, `${forSale.length} published products from the Bridge`, "No published products: nothing to sell yet (the Bridge publishes them)")

  const companiesSelling = new Set(published.map((p) => String(p.metadata?.company ?? "")))
  for (const loc of f.locations) {
    const m = loc.metadata ?? {}
    const company = String(m.company ?? "")
    const named = ["erpnext_company", "erpnext_warehouse", "erpnext_cost_center"].every((k) => typeof m[k] === "string" && (m[k] as string).trim())
    const real = named && m.placeholder !== true
    const selling = companiesSelling.has(company)
    pass(real, `${loc.name}: real ERPNext names`, `${loc.name}: ERPNext names are placeholders or missing (src/scripts/set-location-erpnext.ts with CONFIRMED=yes)`, !selling)
    if (!m.erpnext_tax_account || !m.erpnext_delivery_account) {
      warnings.push(`${loc.name}: no erpnext_tax_account / erpnext_delivery_account; the Bridge holds its orders for a person unless its connection names them`)
    }
  }

  const throwaway = f.adminEmails.filter((e) => /\.test$|@example\./i.test(e))
  pass(throwaway.length === 0, "No throwaway admin users", `Throwaway admin users exist: ${throwaway.join(", ")}. Delete them in Medusa Admin`, true)
  if (f.adminEmails.length > 4) warnings.push(`${f.adminEmails.length} admin users: every one can do everything (no roles in Medusa open source). Keep the list short`)

  if (f.staffWithoutSecondStep !== undefined) pass(f.staffWithoutSecondStep === 0, "Every admin user has a second sign-in step", `${f.staffWithoutSecondStep} admin user(s) sign in with a password alone (docs/handover/STAFF-SECOND-STEP.md)`, true)
  if (f.keysOfFormerStaff) pass(f.keysOfFormerStaff.length === 0, "No live secret key of somebody who left", `Live secret keys whose maker is no longer an admin user: ${f.keysOfFormerStaff.join(", ")}. Revoke them under Settings, Secret API Keys, unless a system uses them`, true)

  return { ready: problems.length === 0, problems, warnings, passed }
}
