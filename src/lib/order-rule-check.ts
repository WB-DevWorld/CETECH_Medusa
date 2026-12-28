import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import type { BasketLine } from "./basket-stock"
import { wrongAmount, type RuleVariant } from "./order-rule"

type Container = { resolve: (key: string) => any }

/** Refuses an amount that a product isn't sold in. `lines` is the whole basket; only the variants in `ids` are looked at. */
export async function refuseWrongAmount(container: Container, lines: BasketLine[], ids = lines.map((l) => l.variant_id)): Promise<void> {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))]
  if (!wanted.length) return
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "product_variant", fields: ["id", "title", "metadata", "product.title"], filters: { id: wanted } })
  const wrong = wrongAmount(lines, data as RuleVariant[])
  if (wrong) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, wrong.message, wrong.code)
}
