import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createShippingOptionsWorkflow } from "@medusajs/medusa/core-flows"

/**
 * "Delivery paid to the rider" (CM-040): a delivery choice that adds nothing to the order, beside the
 * priced ones of CM-031. For CETECH's own shop. Usage:
 *   ACTION=show|on|off [COMPANY_CODES=cb,cetech] pnpm exec medusa exec ./src/scripts/rider-delivery.ts
 * on:  makes `<code>-delivery-rider` at each company's stock location, or shows it again.
 * off: hides it from every shop. Old orders keep it, and `on` brings it back.
 * Safe to run again. It changes no other option. On production only on the owner's word.
 *
 * Who is offered it: only a basket whose address has the region "Greater Accra", spelled exactly so.
 * CETECH's shop sends a region; Matlao sends none (MATLAO-STOREFRONT-CONTRACT.md), so its list of
 * choices stays as it was, although both shops sell from the same location.
 *
 * It has a fulfilment set of its own, of its own type, because the seed (company.ts) works on the
 * first zone of the location's "shipping" set and must keep finding the zone it made. Medusa Admin's
 * location page shows only "shipping" and "pickup" sets, so switch this choice here, not there.
 *
 * The name must keep the words "paid to the rider": the shop and the Bridge know such an order by them.
 *
 * It imports nothing from this repository, so one server can run this file before a release carries it.
 */
const CODE = "delivery-rider"
const SET_TYPE = "shipping-rider"
const REGION = "Greater Accra"
const DESCRIPTION = "Nothing is added to this order for delivery. We tell you the rider's price before your order leaves, and you pay the rider yourself when it arrives."

export default async function riderDelivery({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const action = process.env.ACTION?.trim()
  if (action !== "show" && action !== "on" && action !== "off") throw new Error("Give ACTION=show, on or off")
  const codes = (process.env.COMPANY_CODES ?? "cb,cetech").split(",").map((c) => c.trim()).filter(Boolean)

  const locations = await container.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { take: 1000 })
  const [region] = await container.resolve(Modules.REGION).listRegions({ currency_code: "ghs" })
  const [profile] = await fulfillment.listShippingProfiles({ type: "default" })
  if (!region || !profile) throw new Error("No cedi region or default shipping profile: run the seed first")
  // Every company is checked before anything is changed.
  const found = codes.map((code) => {
    const own = locations.filter((l) => l.metadata?.company === code)
    if (own.length !== 1) throw new Error(`${own.length} stock locations have metadata.company = ${code}, not one`)
    return { code, location: own[0] }
  })

  for (const { code, location } of found) {
    const typeCode = `${code}-${CODE}`
    const [option] = (await fulfillment.listShippingOptions({ type: { code: typeCode } } as never, { relations: ["type", "rules"] })) as any[]
    const rule = option?.rules?.find((r: any) => r.attribute === "enabled_in_store")
    const state = !option ? "not made" : rule?.value === "true" ? "on" : "off"
    if (action === "show" || state === action || (action === "off" && !option)) {
      logger.info(`${typeCode} is ${state}`)
      continue
    }
    if (option) {
      if (!rule) throw new Error(`${typeCode} has no enabled_in_store rule`)
      await fulfillment.updateShippingOptionRules([{ id: rule.id, attribute: "enabled_in_store", operator: "eq", value: action === "on" ? "true" : "false" }] as never)
      logger.info(`Switched ${typeCode} ${action}`)
      continue
    }
    // The seller's name as the customer already reads it on this company's next-day delivery (it may differ from ERPNext's).
    const [nextDay] = await fulfillment.listShippingOptions({ type: { code: `${code}-delivery-next-day` } } as never)
    const company = String(nextDay?.name.split(" from ")[1] ?? location.metadata?.erpnext_company ?? location.name)
    const name = `${location.name}: Delivery paid to the rider`
    // A run that stopped halfway left its set behind: use it.
    let [set] = await fulfillment.listFulfillmentSets({ name }, { relations: ["service_zones"] })
    set ??= await fulfillment.createFulfillmentSets({
      name,
      type: SET_TYPE,
      service_zones: [{ name: `${REGION}: ${code} ${CODE}`, geo_zones: [{ type: "province", country_code: "gh", province_code: REGION }] }],
    })
    await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_set_id: set.id } })
    const label = `Delivery in ${REGION} from ${company}, paid to the rider`
    await createShippingOptionsWorkflow(container).run({
      input: [{
        name: label,
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: set.service_zones[0].id,
        shipping_profile_id: profile.id,
        type: { label, description: DESCRIPTION, code: typeCode },
        prices: [{ currency_code: "ghs", amount: 0 }, { region_id: region.id, amount: 0 }],
        rules: [{ attribute: "enabled_in_store", value: "true", operator: "eq" }, { attribute: "is_return", value: "false", operator: "eq" }],
        metadata: { company: code, service: CODE, paid_to: "rider" },
      } as never],
    })
    logger.info(`Made ${typeCode}: "${label}"`)
  }
}
