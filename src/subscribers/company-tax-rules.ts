import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { syncTarget } from "../lib/company-tax"
import { companyOf } from "../lib/company-tax-plan"

// A product the Bridge makes or changes goes onto its company's tax lines (set by the Bridge from
// ERPNext) at once, so it never sells with another company's tax (src/lib/company-tax.ts).
// A failure is passed on, so the event bus tries again; doing it twice changes nothing.
export default async function companyTaxRules({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const [product] = await container.resolve(Modules.PRODUCT).listProducts({ id: data.id }, { select: ["id", "metadata"] })
    if (!product) return
    await syncTarget(container, { reference: "product", reference_id: product.id }, companyOf(product.metadata))
  } catch (e) {
    logger.warn(`Company tax lines: could not check product ${data.id}: ${(e as Error).message}`)
    throw e
  }
}

export const config: SubscriberConfig = { event: ["product.created", "product.updated"] }
