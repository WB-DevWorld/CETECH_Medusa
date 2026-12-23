import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { isExpired } from "../lib/momo"
import { cancelHeld, momoService } from "../lib/momo-store"

// CM-032: every minute, an order paid by manual MoMo whose hold ran out (15 minutes, or 30 with
// the one extension) without proof is cancelled, so its stock goes back on sale. A payment sent
// for confirmation is never cancelled here: staff confirm or reject it.
export default async function momoExpire(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const waiting = (await momoService(container).listMomoPayments({ status: "awaiting_payment" } as never, { take: 200 })) as any[]
  for (const record of waiting.filter((r) => isExpired(r))) {
    try {
      await cancelHeld(container, record, "expired", "momo-expire", null)
      logger.info(`momo-expire: order ${record.order_id} cancelled, no payment proof in time`)
    } catch (e) {
      logger.warn(`momo-expire: could not cancel order ${record.order_id} (${(e as Error).message})`)
    }
  }
}

export const config = { name: "momo-expire", schedule: "* * * * *" }
