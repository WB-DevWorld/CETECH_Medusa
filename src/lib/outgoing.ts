import { sendEvent, sendOnce, webhookConfig, type BridgeEvent } from "./bridge-webhook"
import { plansConfig } from "./launch-checks"
import type { PlanEvent } from "./matlao-plans"
import { sendReport, trackingConfig, type Report } from "./matlao-tracking"
import type { ShopEvent } from "./shop-messages"

// What Medusa tells other systems, and how each of them is told (CM-066). src/modules/outgoing keeps the lines.
// Addresses and secrets are read when a message goes out, so they are never kept in a line.

export type Messages = { bridge: BridgeEvent; plans: PlanEvent; tracking: Report; shop: ShopEvent }
export type Line = keyof Messages

/**
 * CETECH's shop and Matlao's tracking hear of an order only here, so a message they did not take goes out again
 * after these waits, about a day in all, whatever the reason was. Meanwhile it holds up nobody, not even its own line.
 */
export const AGAIN: readonly Line[] = ["shop", "tracking"]
const MINUTE = 60_000
export const AGAIN_MS = [15_000, 30_000, 2 * MINUTE, 10 * MINUTE, 30 * MINUTE, ...Array<number>(23).fill(60 * MINUTE)]

/** Sends one message. Answers why, when the receiver did not take it. */
export const LINES: { [L in Line]: (message: Messages[L]) => Promise<string | undefined> } = {
  bridge: async (event) => {
    const config = webhookConfig()
    if (!config) return undefined
    const result = await sendEvent(config, event)
    return result.ok ? undefined : `The Commerce Bridge did not take ${event.topic} for order ${event.order.id} (HTTP ${result.status}). Its hourly read will pick the order up.`
  },
  plans: async (event) => {
    const config = plansConfig()
    if (!config) return undefined
    const result = await sendEvent({ url: config.webhookUrl, secret: config.secret }, event)
    return result.ok ? undefined : `Matlao did not take ${event.topic} for invoice ${event.invoice_id} (HTTP ${result.status}). Its own check will pick it up.`
  },
  tracking: async (report) => {
    const config = trackingConfig()
    if (!config) return undefined
    const result = await sendReport(config, report)
    return result.ok ? undefined : `Matlao did not take the ${report.status} report for order ${report.orderId} (HTTP ${result.status}): ${result.body}`
  },
  // CETECH's own shop: order.placed (issue 67) and the messages of ./shop-messages.ts (CM-053).
  shop: async (event) => {
    const config = webhookConfig(process.env, "CETECH_ORDER")
    if (!config) return undefined
    const result = await sendOnce(config, event)
    return result.ok ? undefined : `The CETECH shop did not take ${event.topic} for order ${event.order.id} (HTTP ${result.status}). The order itself is not affected.`
  },
}
