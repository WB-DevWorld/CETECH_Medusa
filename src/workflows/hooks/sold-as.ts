import type { MedusaContainer } from "@medusajs/framework/types"
import { completeCartWorkflow } from "@medusajs/medusa/core-flows"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { lineWithPromises, soldAs } from "../../lib/sold-as"

// Keeps condition, faults and warranty on each order line as they stood when the order was made. The
// shopper has paid by now, so a failure here is logged and never stops the order.
//
// Medusa 2.24.3 keeps a line's metadata twice, on the line and on its entry for this version of the
// order, and an answer shows the one or the other depending on the fields asked for. Both are written.

type Line = { id: string; detail?: { id: string } | null; metadata?: Record<string, unknown> | null; variant?: { metadata?: Record<string, unknown> | null; product?: { metadata?: Record<string, unknown> | null } | null } | null }

// Medusa calls this hook inside a condition, so its types don't list it (read in 2.24.3).
type OrderCreated = (handler: (input: { order_id: string }, context: { container: MedusaContainer }) => Promise<void>) => void
const { orderCreated } = completeCartWorkflow.hooks as unknown as { orderCreated: OrderCreated }

orderCreated(async ({ order_id }, { container }) => {
  try {
    const { data: [order] } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
      entity: "order",
      fields: ["id", "items.id", "items.metadata", "items.detail.id", "items.variant.metadata", "items.variant.product.metadata"],
      filters: { id: order_id },
    })
    const orders = container.resolve(Modules.ORDER)
    for (const line of ((order as unknown as { items?: (Line | null)[] } | undefined)?.items ?? [])) {
      const metadata = line && lineWithPromises(line.metadata, soldAs(line.variant?.product?.metadata, line.variant?.metadata))
      if (!line || !metadata) continue
      await orders.updateOrderLineItems(line.id, { metadata })
      if (line.detail) await orders.updateOrderItem(line.detail.id, { metadata })
    }
  } catch (error) {
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`sold-as: order ${order_id} was made without its lines' condition and warranty: ${(error as Error).message}`)
  }
})
