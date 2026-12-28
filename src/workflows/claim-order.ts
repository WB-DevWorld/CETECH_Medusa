import { createWorkflow, transform, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { registerOrderChangesStep, updateOrdersStep } from "@medusajs/medusa/core-flows"

type Input = { order_id: string; guest_id: string; customer_id: string; shop: string }

/**
 * Gives a guest's order to a customer (CM-058): the order's customer and nothing else, with a line in the
 * order's history that names both, so that a wrong one can be put back. Not Medusa's own transfer, which
 * makes a request with a secret token and a new version of the order. No event: nothing about the sale
 * changes, so neither the shop nor the Bridge gets a message.
 */
export const claimOrderWorkflow = createWorkflow("claim-order", (input: Input) => {
  updateOrdersStep(transform({ input }, ({ input }) => ({
    selector: { id: input.order_id, customer_id: input.guest_id },
    update: { customer_id: input.customer_id },
  })))
  registerOrderChangesStep(transform({ input }, ({ input }) => [{
    order_id: input.order_id,
    change_type: "update_order" as const,
    description: `Put into the customer's account by the shop ${input.shop}`,
    details: { type: "customer_id", old: input.guest_id, new: input.customer_id },
  }]))
  return new WorkflowResponse(input)
})
