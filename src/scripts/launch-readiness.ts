import type { ExecArgs } from "@medusajs/framework/types"
import { companyRates } from "../lib/company-tax"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { BRIDGE_USER_EMAIL } from "../lib/bridge-access"
import { findBridgeUser, liveBridgeKeys } from "../lib/bridge-keys"
import { BUILT_IN_SHOPS, launchCheck, paystackShops } from "../lib/launch-checks"
import { judgeReadiness } from "../lib/launch-readiness"
import { keysOfFormerStaff, staffSignIns } from "../lib/staff-sign-ins"

/**
 * Production readiness check. READS ONLY: it changes nothing, so it is safe to run at any time.
 * In the production `medusa` container's terminal:
 *
 *   cd /srv/.medusa/server && /srv/node_modules/.bin/medusa exec ./src/scripts/launch-readiness.js
 *
 * It prints each check, then READY or NOT READY. Part of the go/no-go list
 * (docs/handover/GO-NO-GO-AND-ROLLBACK.md). The rules are in src/lib/launch-readiness.ts.
 */
export default async function launchReadiness({ container }: ExecArgs) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const [region] = await container.resolve(Modules.REGION).listRegions({ name: "Ghana" })
  let providers: string[] = []
  if (region) {
    const { data } = await query.graph({ entity: "region_payment_provider", fields: ["payment_provider_id"], filters: { region_id: region.id } })
    providers = (data as { payment_provider_id: string }[]).map((l) => l.payment_provider_id)
  }
  const locations = await container.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { take: 500 })
  const products = await container.resolve(Modules.PRODUCT).listProducts({}, { select: ["id", "handle", "status", "metadata"], take: 100000 })
  const keys = await container.resolve(Modules.API_KEY).listApiKeys({ title: "Matlao API", type: "publishable" })
  const bridgeUser = await findBridgeUser(container)
  const bridgeKeys = bridgeUser ? await liveBridgeKeys(container, bridgeUser.id) : []
  const users = await container.resolve(Modules.USER).listUsers({}, { take: 500 })
  const [store] = await container.resolve(Modules.STORE).listStores()
  const channels = await container.resolve(Modules.SALES_CHANNEL).listSalesChannels({}, { take: 500 })

  const taxRegion = (await container.resolve(Modules.TAX).listTaxRegions({ country_code: "gh" })).find((r) => !r.province_code)
  const held = taxRegion ? await companyRates(container) : null

  const result = judgeReadiness({
    tax: { provider: taxRegion?.provider_id ?? null, offCompanies: held ? [...held.byCompany.entries()].filter(([, r]) => r.metadata?.enabled !== true).map(([c]) => c) : [] },
    settings: launchCheck(process.env),
    region: region ? { name: region.name, currency: region.currency_code, providers } : null,
    locations: locations.map((l: any) => ({ name: l.name, metadata: l.metadata ?? null })),
    products: products.map((p: any) => ({ handle: p.handle ?? "", status: p.status, metadata: p.metadata ?? null })),
    matlaoKey: keys.some((k: any) => !k.revoked_at),
    bridgeUser: !!bridgeUser,
    bridgeKeys: bridgeKeys.length,
    adminEmails: users.map((u: any) => u.email).filter((e: string) => e !== BRIDGE_USER_EMAIL),
    ownChannelListed: paystackShops().filter((s) => s.channelId).flatMap((s) => {
      const channel = channels.find((c) => c.id === s.channelId)
      const own = channel && (channel.id === store?.default_sales_channel_id || BUILT_IN_SHOPS.some((b) => b.channel === channel.name))
      return own ? [`${s.source} -> ${channel.name}`] : []
    }),
    staffWithoutSecondStep: (await staffSignIns(container)).filter((p) => !p.second_step).length,
    keysOfFormerStaff: await keysOfFormerStaff(container),
    channelCompanies: !!store?.metadata?.channel_companies,
  })

  for (const line of result.passed) console.log(`ok       ${line}`)
  for (const line of result.warnings) console.log(`warning  ${line}`)
  for (const line of result.problems) console.log(`PROBLEM  ${line}`)
  console.log(result.ready ? "\nREADY: no problems (read the warnings)." : `\nNOT READY: ${result.problems.length} problem(s) above.`)
  if (!result.ready) process.exitCode = 1
}
