import type { ITaxProvider, TaxTypes } from "@medusajs/framework/types"
import { splitRate, type RateIn } from "../../lib/ghana-tax"
import { ratesForLine } from "../../lib/sellers"

/**
 * Ghana tax provider (tp_ghana_ghana). Medusa's own provider gives at most one rate per line;
 * this one turns the Ghana rate into three lines, VAT 15%, NHIL 2.5% and GETFund 2.5%, each on
 * the net amount. A company whose tax is switched off has a 0% rate on its products and delivery
 * options (src/lib/company-tax.ts), which gives no tax line. A line with its own seller (CM-036) uses
 * that seller's rate, which src/workflows/hooks/sellers.ts passes in. See docs/handover/GHANA-TAX.md.
 */
export default class GhanaTaxProvider implements ITaxProvider {
  static identifier = "ghana"

  getIdentifier(): string {
    return GhanaTaxProvider.identifier
  }

  async getTaxLines(
    itemLines: TaxTypes.ItemTaxCalculationLine[],
    shippingLines: TaxTypes.ShippingTaxCalculationLine[],
    context: TaxTypes.TaxCalculationContext,
  ): Promise<(TaxTypes.ItemTaxLineDTO | TaxTypes.ShippingTaxLineDTO)[]> {
    const provider_id = this.getIdentifier()
    const additional = (context as { additional_context?: unknown }).additional_context
    const items = itemLines.flatMap((l) =>
      ratesForLine<RateIn>(l.line_item.id, l.rates as RateIn[], additional).flatMap((r) => splitRate(r).map((p) => ({ ...p, rate_id: r.id, line_item_id: l.line_item.id, provider_id }))),
    )
    const shipping = shippingLines.flatMap((l) =>
      l.rates.flatMap((r) => splitRate(r).map((p) => ({ ...p, rate_id: r.id, shipping_line_id: l.shipping_line.id, provider_id }))),
    )
    return [...items, ...shipping]
  }
}
