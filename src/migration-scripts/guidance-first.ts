import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"

// Medusa puts every widget at the end of its page, whatever its zone is called. This saves, once per database,
// the shared page layout that puts our guidance first (CM-059): what has no place of its own counts as 0.
// A shared layout that somebody saved in Medusa Admin stays as it is, and so does a person's own.
export const FIRST: Record<string, Record<string, { order: number }>> = {
  "order.list": { "widget:cetech-to-do-banner": { order: -1 } },
  "order.details": { "widget:cetech-order-next-step": { order: -1 } },
  "product.details": { "widget:cetech-product-in-shops": { order: -1 } },
  sidebar: { "core:Searchbar": { order: -2 }, "core:nav:/to-do": { order: -1 } },
}

export default async function guidanceFirst({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const settings = container.resolve(Modules.SETTINGS)
    for (const [zone, widgets] of Object.entries(FIRST)) {
      if (await settings.getSystemDefaultLayoutConfiguration(zone)) continue
      await settings.setSystemDefaultLayoutConfiguration(zone, { widgets })
    }
  } catch (e) {
    // Where the guidance stands is never worth a shop that doesn't start.
    logger.warn(`The guidance could not be put first on its pages: ${(e as Error).message}`)
  }
}
