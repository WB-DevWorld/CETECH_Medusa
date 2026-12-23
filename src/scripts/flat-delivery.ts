import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { SHOP } from "./ghana"

/**
 * Switches the plain GHS 30 Delivery (CM-007) off or back on in the shops (CM-031). Usage:
 *   ACTION=off pnpm exec medusa exec ./src/scripts/flat-delivery.ts
 *   ACTION=on  pnpm exec medusa exec ./src/scripts/flat-delivery.ts   (undo)
 * Run `off` once the Matlao shop shows the delivery services of CM-031 (next day, same day, by bus);
 * before that, the GHS 30 Delivery is the only delivery Matlao offers. On production only on the
 * owner's word. Off means the option's "shown in store" rule is false: it stays in the admin, old
 * orders keep it, and `on` brings it back. Every company's `<code>-delivery` option is changed; the
 * other options are not. Safe to run again.
 */
export default async function flatDelivery({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const action = process.env.ACTION?.trim()
  if (action !== "off" && action !== "on") throw new Error("Give ACTION=off or ACTION=on")
  const wanted = action === "on" ? "true" : "false"

  const options = await fulfillment.listShippingOptions({}, { relations: ["type", "rules"], take: 1000 })
  const flat = options.filter((o: any) => o.type?.code?.endsWith(`-${SHOP.delivery.code}`))
  for (const option of flat as any[]) {
    const rule = (option.rules ?? []).find((r: any) => r.attribute === "enabled_in_store")
    if (rule?.value === wanted || (rule && JSON.stringify(rule.value) === JSON.stringify(wanted))) {
      logger.info(`"${option.name}" is already ${action}`)
      continue
    }
    if (rule) await fulfillment.updateShippingOptionRules([{ id: rule.id, attribute: "enabled_in_store", operator: "eq", value: wanted }] as never)
    else await fulfillment.createShippingOptionRules([{ shipping_option_id: option.id, attribute: "enabled_in_store", operator: "eq", value: wanted }] as never)
    logger.info(`Switched "${option.name}" ${action}`)
  }
  if (!flat.length) logger.info("No GHS 30 Delivery option found")
}
