import type { MedusaContainer } from "@medusajs/framework/types"
import { completeCartWorkflow } from "@medusajs/medusa/core-flows"
import { orderKeepsClosedDays } from "./delivery-holidays"
import { orderKeepsSoldAs } from "./sold-as"

// What an order keeps from the moment it is made. Medusa takes one handler for each hook and doesn't
// start with a second one, so everything that uses this hook is called from here. The customer has paid
// by now: each part logs its own failure and never throws.

type OrderCreated = (handler: (input: { order_id: string }, context: { container: MedusaContainer }) => Promise<void>) => void
// Medusa calls this hook inside a condition, so its types don't list it (read in 2.24.3).
const { orderCreated } = completeCartWorkflow.hooks as unknown as { orderCreated: OrderCreated }

orderCreated(async ({ order_id }, { container }) => {
  await orderKeepsClosedDays(order_id, container)
  await orderKeepsSoldAs(order_id, container)
})
