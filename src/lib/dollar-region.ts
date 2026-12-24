import type { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"

/** The dollar region, or null while dollars are off (src/scripts/dollars.ts makes it). */
export async function dollarRegion(container: MedusaContainer) {
  const [region] = await container.resolve(Modules.REGION).listRegions({ currency_code: "usd" })
  return region ?? null
}
