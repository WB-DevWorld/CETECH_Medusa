import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { taxSplit, type TaxSplit } from "./ghana-tax"

const FIELDS = [
  "id", "currency_code", "total",
  "items.id", "items.total", "items.tax_lines.code", "items.tax_lines.rate", "items.tax_lines.description", "items.tax_lines.total",
  "shipping_methods.id", "shipping_methods.total", "shipping_methods.tax_lines.code", "shipping_methods.tax_lines.rate", "shipping_methods.tax_lines.description", "shipping_methods.tax_lines.total",
]

/** The rounded VAT, NHIL and GETFund split of a cart or an order (src/lib/ghana-tax.ts). */
export async function taxSplitOf(container: MedusaContainer, entity: "cart" | "order", id: string, perLine = false): Promise<TaxSplit> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [record] } = await query.graph({ entity, fields: FIELDS, filters: { id } })
  if (!record) throw new MedusaError(MedusaError.Types.NOT_FOUND, `${entity} ${id} was not found`)
  return taxSplit(record as any, perLine)
}
