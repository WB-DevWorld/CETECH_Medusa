import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils"
import { createProductsWorkflow, createSalesChannelsWorkflow, updateProductsWorkflow } from "@medusajs/medusa/core-flows"
import { PLANS_CHANNEL, WALLET, planSku } from "../lib/matlao-plans"
import type { ChannelCompanies } from "./channels"

/**
 * Sets up Matlao's paid plans (CM-032): the "Matlao plans" sales channel and one product per plan,
 * with no stock, no delivery and no price (Matlao sends each amount). The channel gets no
 * publishable key, so no storefront can list or buy them. Usage:
 *
 *   COMPANY_CODE=<the company that sells the plans> medusa exec ./src/scripts/matlao-plans.js
 *
 * The company must exist here already (src/scripts/add-company.ts adds one); its tax lines from
 * ERPNext apply. Safe to run again. With another COMPANY_CODE it moves the plans to that company:
 * later payments use it, orders already placed keep theirs. PLANS="Basic,Plus" limits or adds plans.
 */
export default async function matlaoPlans({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const company = process.env.COMPANY_CODE?.trim()
  const plans = (process.env.PLANS ?? "Basic,Plus,Pro,Max,Ultra,Wallet").split(",").map((p) => p.trim()).filter(Boolean)
  const locations = await container.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { take: 500 })
  const home = locations.find((l) => company && l.metadata?.company === company)
  if (!company || !home) {
    throw new Error(`Give COMPANY_CODE, the company that sells the plans. Known here: ${locations.map((l) => l.metadata?.company).filter(Boolean).join(", ") || "none"}. Add another with add-company first.`)
  }

  const channels = container.resolve(Modules.SALES_CHANNEL)
  let [channel] = await channels.listSalesChannels({ name: PLANS_CHANNEL })
  if (!channel) {
    const { result } = await createSalesChannelsWorkflow(container).run({ input: { salesChannelsData: [{ name: PLANS_CHANNEL, description: "Matlao's own paid plans. Sold only through Matlao's server; no storefront key." }] } })
    channel = result[0]
    logger.info(`Made sales channel ${PLANS_CHANNEL}`)
  }

  // The Bridge may set tax lines only for a company some channel lists. A company that already sells
  // elsewhere is not listed here, because the Bridge would then put its shop goods in this channel.
  const stores = container.resolve(Modules.STORE)
  const [store] = await stores.listStores()
  const setting = (store.metadata?.channel_companies as ChannelCompanies | undefined) ?? {}
  const { [channel.id]: held, ...others } = setting
  const wanted = Object.values(others).flat().includes(company) ? undefined : [company]
  if (JSON.stringify(held) !== JSON.stringify(wanted)) {
    await stores.updateStores(store.id, { metadata: { ...(store.metadata ?? {}), channel_companies: wanted ? { ...others, [channel.id]: wanted } : others } })
  }

  const products = container.resolve(Modules.PRODUCT)
  const metadata = { company, company_name: home.metadata?.erpnext_company ?? company, matlao_plan: true, no_pickup: true }
  for (const plan of plans) {
    const sku = planSku(plan)
    const [variant] = await products.listProductVariants({ sku }, { relations: ["product"] })
    if (!variant) {
      await createProductsWorkflow(container).run({
        input: {
          products: [{
            title: plan === WALLET ? "Matlao wallet top-up" : `Matlao ${plan} plan`, handle: sku.toLowerCase(), status: ProductStatus.PUBLISHED, discountable: false, metadata,
            options: [{ title: "Plan", values: [plan] }],
            variants: [{ title: plan, sku, options: { Plan: plan }, manage_inventory: false, prices: [] }],
            sales_channels: [{ id: channel.id }],
          }],
        },
      })
      logger.info(`Made ${sku}, sold by ${company}`)
    } else if (variant.product?.metadata?.company !== company) {
      await updateProductsWorkflow(container).run({ input: { selector: { id: variant.product!.id }, update: { metadata } } })
      logger.info(`${sku} is now sold by ${company}`)
    }
  }
  logger.info(`Matlao plans are set up: ${plans.join(", ")}, sold by ${company}.`)
}
