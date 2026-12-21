import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendAlert } from "../lib/alerts"
import { decideAlerts, describeGap, type GapState } from "../lib/paystack-reconcile"
import { findPaidWithoutOrder, reconcileEnabled } from "../lib/paystack-reconcile-run"

// MX-001 (docs/quality/EXPERIENCE-AUDIT.md): every 15 minutes, compares Paystack's successful
// payments of the last 48 hours with Medusa's orders and alerts ALERT_WEBHOOK_URL about any
// payment with no order. Every gap is also in the log. Read-only: it never makes an order or
// refunds; a person decides. Off without PAYSTACK_SECRET_KEY, or with PAYSTACK_RECONCILE=off.
let state: GapState = { open: new Map() }

export default async function paystackReconcile(container: MedusaContainer) {
  if (!reconcileEnabled()) return
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const where = process.env.MEDUSA_ENV || "medusa"
  try {
    const { checked, gaps } = await findPaidWithoutOrder(container)
    for (const g of gaps) logger.warn(`paystack-reconcile: ${describeGap(g)}`)
    const decided = decideAlerts(gaps, state, Date.now())
    state = decided.state
    for (const m of decided.messages) await sendAlert(process.env.ALERT_WEBHOOK_URL, `[CETECH Medusa ${where}] ${m}`)
    logger.info(`paystack-reconcile: ${checked} successful Paystack payments checked, ${gaps.length} without an order`)
  } catch (e) {
    logger.warn(`paystack-reconcile: could not check (${(e as Error).message})`)
  }
}

export const config = {
  name: "paystack-reconcile",
  schedule: "*/15 * * * *",
}
