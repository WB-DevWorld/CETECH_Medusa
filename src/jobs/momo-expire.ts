import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { isExpired } from "../lib/momo"
import { cancelHeld, momoService, oneAtATime, recordMissing } from "../lib/momo-store"

// CM-033: every minute, an order paid by manual MoMo whose hold ran out (15 minutes, or 30 with
// the one extension) without proof is cancelled, so its stock goes back on sale. A payment sent
// for confirmation is never cancelled here: staff confirm or reject it.
export default async function momoExpire(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    for (const id of await recordMissing(container)) logger.info(`momo-expire: order ${id} had no MoMo record; made now, its time runs from when it was placed`)
  } catch (e) {
    logger.warn(`momo-expire: could not look for orders without a record (${(e as Error).message})`)
  }
  const waiting = (await momoService(container).listMomoPayments({ status: "awaiting_payment" } as never, { take: 200 })) as any[]
  for (const record of waiting.filter((r) => isExpired(r))) {
    try {
      const done = await oneAtATime(container, record.order_id, async () => {
        const [now] = (await momoService(container).listMomoPayments({ id: record.id })) as any[]
        if (!now || !isExpired(now)) return false // its proof or its extension arrived at this moment
        await cancelHeld(container, now, "expired", "momo-expire", null)
        return true
      })
      if (done) logger.info(`momo-expire: order ${record.order_id} cancelled, no payment proof in time`)
    } catch (e) {
      logger.warn(`momo-expire: could not cancel order ${record.order_id} (${(e as Error).message})`)
    }
  }
}

export const config = { name: "momo-expire", schedule: "* * * * *" }
