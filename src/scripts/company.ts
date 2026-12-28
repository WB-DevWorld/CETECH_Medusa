import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  createShippingOptionsWorkflow,
  createStockLocationsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
} from "@medusajs/medusa/core-flows"
import { DELIVERY_SERVICES, GHANA, SHOP } from "./ghana"
import { type ChannelCompanies, channelIdsFor, UNLINKED_KEY, renamedCompany, renamedOptionCode } from "./channels"
export type { ChannelCompanies }

/** A company of ERPNext whose products this Medusa sells. Any number may be added. */
export type Company = {
  code: string
  erpnextCompany: string
  location: { name: string; address: string; city: string; erpnextWarehouse: string; erpnextCostCenter: string }
}

export async function channelCompanies(container: MedusaContainer): Promise<ChannelCompanies> {
  const [store] = await container.resolve(Modules.STORE).listStores()
  return (store.metadata?.channel_companies as ChannelCompanies | undefined) ?? {}
}

/**
 * Makes the company's stock location (its ERPNext warehouse and cost centre in metadata, which
 * the Bridge puts on that company's Sales Orders and payments), links it to the
 * channels whose setting lists the company (not where it sells unlinked, CM-037), and gives it delivery and pickup. Safe to run
 * again: nothing is made twice.
 */
export async function ensureCompany(
  container: MedusaContainer,
  company: Company,
  { regionId, profileId, setting }: { regionId: string; profileId: string; setting: ChannelCompanies },
) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const locations = container.resolve(Modules.STOCK_LOCATION)

  let [location] = await locations.listStockLocations({ name: company.location.name })
  if (!location) {
    const { result } = await createStockLocationsWorkflow(container).run({
      input: { locations: [{ name: company.location.name, address: { address_1: company.location.address, city: company.location.city, country_code: GHANA.country }, metadata: { company: company.code, erpnext_company: company.erpnextCompany, erpnext_warehouse: company.location.erpnextWarehouse, erpnext_cost_center: company.location.erpnextCostCenter, placeholder: true } }] },
    })
    location = result[0]
    await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" } })
    logger.info(`Made stock location ${company.location.name}`)
  }
  // A store made before its address was known gets it now; an address someone typed is kept.
  if (company.location.address !== "To be confirmed") {
    const [current] = await locations.listStockLocations({ id: location.id }, { relations: ["address"] })
    if (!current.address?.address_1 || current.address.address_1 === "To be confirmed") {
      await locations.updateStockLocations({ id: location.id }, { address: { address_1: company.location.address, city: company.location.city, country_code: GHANA.country } } as never)
      logger.info(`Set ${company.location.name} address to ${company.location.address}`)
    }
  }

  const { data: located } = await query.graph({ entity: "stock_location", fields: ["id", "sales_channels.id", "fulfillment_sets.id", "fulfillment_sets.type"], filters: { id: location.id } })
  const linked = new Set(((located[0]?.sales_channels ?? []) as { id: string }[]).map((c) => c.id))
  const [store] = await container.resolve(Modules.STORE).listStores()
  const unlinked = (store.metadata?.[UNLINKED_KEY] as ChannelCompanies | undefined) ?? {}
  const add = channelIdsFor(company.code, setting, unlinked).filter((id) => !linked.has(id))
  if (add.length) await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add } })

  // Option names carry the company, so Matlao can show only the options of the companies in a basket.
  const sets = (located[0]?.fulfillment_sets ?? []) as { id: string; type: string }[]
  for (const kind of [SHOP.delivery, SHOP.pickup]) {
    if (sets.some((set) => set.type === kind.type)) continue
    const label = kind.type === "pickup" ? `Pick up at the ${company.erpnextCompany} store` : `${kind.optionName} from ${company.erpnextCompany}`
    const set = await fulfillment.createFulfillmentSets({
      name: `${company.location.name}: ${kind.setName}`,
      type: kind.type,
      service_zones: [{ name: `Ghana: ${company.code} ${kind.code}`, geo_zones: [{ country_code: GHANA.country, type: "country" }] }],
    })
    await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_set_id: set.id } })
    await createShippingOptionsWorkflow(container).run({
      input: [{
        name: label,
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: set.service_zones[0].id,
        shipping_profile_id: profileId,
        type: { label, description: kind.description, code: `${company.code}-${kind.code}` },
        prices: [{ currency_code: GHANA.currency, amount: kind.price }, { region_id: regionId, amount: kind.price }],
        rules: [{ attribute: "enabled_in_store", value: "true", operator: "eq" }, { attribute: "is_return", value: "false", operator: "eq" }],
        metadata: { placeholder: kind.placeholder, company: company.code },
      } as never],
    })
    logger.info(`Made ${kind.type} option "${label}" at GHS ${kind.price}${kind.placeholder ? " (placeholder)" : ""}`)
  }
  await ensureDeliveryServices(container, company, { regionId, profileId, locationId: location.id })
}

/** The price rows of a delivery service: its price, and nothing from `freeFrom` cedis of goods. */
export function servicePrices(service: { price: number; freeFrom: number | null }, regionId: string) {
  const base = [{ currency_code: GHANA.currency, amount: service.price }, { region_id: regionId, amount: service.price }]
  if (service.freeFrom === null) return base
  const rules = [{ attribute: "item_total", operator: "gte", value: service.freeFrom }]
  return [...base, { currency_code: GHANA.currency, amount: 0, rules }, { region_id: regionId, amount: 0, rules }]
}

/**
 * Adds the DELIVERY_SERVICES options to the company's delivery fulfilment set (beside its GHS 30
 * Delivery). Safe to run again: an option whose type code exists is left alone, so a price the
 * owner changes in the admin is kept.
 */
export async function ensureDeliveryServices(
  container: MedusaContainer,
  company: Company,
  { regionId, profileId, locationId }: { regionId: string; profileId: string; locationId: string },
) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "stock_location",
    fields: ["id", "fulfillment_sets.type", "fulfillment_sets.service_zones.id", "fulfillment_sets.service_zones.shipping_options.type.code"],
    filters: { id: locationId },
  })
  const sets = (data[0]?.fulfillment_sets ?? []) as { type: string; service_zones: { id: string; shipping_options: { type?: { code: string } }[] }[] }[]
  const zone = sets.find((set) => set.type === SHOP.delivery.type)?.service_zones?.[0]
  if (!zone) return
  const have = new Set((zone.shipping_options ?? []).map((o) => o.type?.code))
  for (const service of DELIVERY_SERVICES) {
    const code = `${company.code}-${service.code}`
    if (have.has(code)) continue
    const label = `${service.optionName} from ${company.erpnextCompany}`
    await createShippingOptionsWorkflow(container).run({
      input: [{
        name: label,
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: zone.id,
        shipping_profile_id: profileId,
        type: { label, description: service.description, code },
        prices: servicePrices(service, regionId),
        rules: [{ attribute: "enabled_in_store", value: "true", operator: "eq" }, { attribute: "is_return", value: "false", operator: "eq" }],
        metadata: { company: company.code, service: service.code, free_from: service.freeFrom },
      } as never],
    })
    logger.info(`Made delivery option "${label}" at GHS ${service.price}${service.freeFrom ? `, free from GHS ${service.freeFrom}` : ""}`)
  }
}

/**
 * Renames a company's short word (store channel_companies, its stock location, delivery options and
 * their type codes). Used once for Consolidated Businesses, `consolidated` -> `cb` (19 Dec 2026), the word
 * ERPNext and the Bridge use. Running it again changes nothing. Products carry the word the Bridge
 * gives them; the Bridge sends `cb`.
 */
export async function renameCompany(container: MedusaContainer, from: string, to: string) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const stores = container.resolve(Modules.STORE)
  const locations = container.resolve(Modules.STOCK_LOCATION)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const [store] = await stores.listStores()
  const setting = (store.metadata?.channel_companies as ChannelCompanies | undefined) ?? {}
  if (Object.values(setting).flat().includes(from)) {
    await stores.updateStores(store.id, { metadata: { ...(store.metadata ?? {}), channel_companies: renamedCompany(setting, from, to) } })
    logger.info(`Company short word ${from} is now ${to} in the channels setting`)
  }
  for (const loc of await locations.listStockLocations({}, { take: 500 })) {
    if ((loc.metadata as any)?.company === from) {
      await locations.updateStockLocations(loc.id, { metadata: { ...(loc.metadata ?? {}), company: to } })
      logger.info(`${loc.name}: company ${from} -> ${to}`)
    }
  }
  for (const o of await fulfillment.listShippingOptions({}, { select: ["id", "metadata"], take: 1000 })) {
    if ((o.metadata as any)?.company === from) await fulfillment.updateShippingOptions(o.id, { metadata: { ...(o.metadata ?? {}), company: to } } as never)
  }
  // Matlao finds an option by its type code (`cb-delivery`, `cb-pickup`), so an old code hides the option.
  for (const type of await fulfillment.listShippingOptionTypes({}, { take: 1000 })) {
    const code = renamedOptionCode(type.code, from, to)
    if (code === type.code) continue
    await fulfillment.updateShippingOptionTypes(type.id, { code })
    logger.info(`Delivery option code ${type.code} is now ${code}`)
  }
  // Products carry the short word too (the Bridge sets it; the samples were seeded with it). The tax rules
  // and Matlao's one-checkout-per-company both read it, so a product left on the old word loses both.
  const products = container.resolve(Modules.PRODUCT)
  for (const p of await products.listProducts({}, { select: ["id", "title", "metadata"], take: 5000 })) {
    if ((p.metadata as any)?.company === from) {
      await products.updateProducts(p.id, { metadata: { ...(p.metadata ?? {}), company: to } })
      logger.info(`${p.title}: company ${from} -> ${to}`)
    }
  }
}
