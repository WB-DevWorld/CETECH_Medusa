import type { OrderStep } from "../../lib/order-steps-query"
import type { ProductResults } from "../../lib/shop-results-query"

/** The answer of GET /admin/to-do. */
export type ToDo = { orders: OrderStep[]; with_erpnext: OrderStep[]; ready_to_publish: ProductResults[]; not_ready: ProductResults[]; more_orders: boolean; more_drafts: boolean }
export const count = (t: ToDo) => t.orders.length + t.ready_to_publish.length
