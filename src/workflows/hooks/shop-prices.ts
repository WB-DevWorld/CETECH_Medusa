import { addToCartWorkflow, createCartWorkflow, refreshCartItemsWorkflow, updateLineItemInCartWorkflow } from "@medusajs/medusa/core-flows"
import { Modules } from "@medusajs/framework/utils"
import { StepResponse } from "@medusajs/framework/workflows-sdk"

// A price list for one shop, or for a customer group, counts in the basket (issue 64). Two gaps in
// Medusa 2.24.3:
// 1. A basket made together with its lines doesn't say which sales channel it is in. The product
//    pages have the same gap: shopPrices in ../../api/middlewares.ts.
// 2. Each server remembers which rules exist ("sales_channel_id", "customer.groups.id") and forgets
//    them only when it changes a price list itself. The others would go on charging the old price
//    until they restart, so here every server forgets them once a minute.

type Container = { resolve: (key: string) => unknown }
const FORGET_MS = 60_000
let forgotten = 0

function forgetRules(container: Container) {
  if (Date.now() - forgotten < FORGET_MS) return
  forgotten = Date.now()
  const pricing = container.resolve(Modules.PRICING) as { pricingRepository_?: { clearAvailableAttributes?: () => void } }
  pricing.pricingRepository_?.clearAvailableAttributes?.()
}

createCartWorkflow.hooks.setPricingContext(async ({ salesChannel }, { container }) => {
  forgetRules(container)
  return new StepResponse({ sales_channel_id: (salesChannel as { id?: string } | null | undefined)?.id })
})
addToCartWorkflow.hooks.setPricingContext(async (_, { container }) => { forgetRules(container) })
refreshCartItemsWorkflow.hooks.setPricingContext(async (_, { container }) => { forgetRules(container) })
updateLineItemInCartWorkflow.hooks.setPricingContext(async (_, { container }) => { forgetRules(container) })
