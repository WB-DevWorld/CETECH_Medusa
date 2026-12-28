import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { notSoldThere, type SoldWhereVariant } from "./sold-where"

type Container = { resolve: (key: string) => any }

/** Refuses goods that may not be sold to the buyer's country, also when they are collected. */
export async function refuseWrongCountry(container: Container, country: string | null | undefined, variantIds: (string | null | undefined)[]): Promise<void> {
  const ids = [...new Set(variantIds.filter((id): id is string => !!id))]
  if (!ids.length) return
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "product_variant", fields: ["id", "metadata", "product.title", "product.metadata"], filters: { id: ids } })
  const refusal = notSoldThere(data as SoldWhereVariant[], country)
  if (refusal) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, refusal.message, refusal.code)
}
