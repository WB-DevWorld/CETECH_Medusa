import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { NOT_IN_SHOP, outsideChannelMessage, variantsOutsideChannel, type NamedVariant } from "./channel-guard"

type Container = { resolve: (key: string) => any }

/**
 * Refuses variants that this shop doesn't sell (CM-026). `gone` also refuses a variant that no longer
 * exists or whose product was taken back to a draft: Medusa checks that when a line is added, not later.
 */
export async function refuseOutsideChannel(container: Container, channelId: string | null | undefined, variantIds: (string | null | undefined)[], { gone = false } = {}): Promise<void> {
  const ids = [...new Set(variantIds.filter((id): id is string => !!id))]
  if (!channelId || !ids.length) return
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "product_variant",
    fields: ["id", "title", "product.title", "product.status", "product.sales_channels.id"],
    filters: { id: ids },
  })
  const variants = data as NamedVariant[]
  const outside = variantsOutsideChannel(variants, channelId)
  if (gone) {
    const sold = new Set(variants.filter((v) => v.product?.status === "published").map((v) => v.id))
    outside.push(...ids.filter((id) => !sold.has(id) && !outside.includes(id)))
  }
  if (outside.length) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, outsideChannelMessage(variants, outside), NOT_IN_SHOP)
}
