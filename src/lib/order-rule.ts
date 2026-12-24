// Pure helper for the smallest amount and the steps a product is sold in; no Medusa imports, so tests
// run it directly. The PIM sets the rule and the Bridge sends it as `cetech_order_rule` on the variant:
// {"min": 10, "step": 5} means at least 10, and only amounts that 5 divides. 0 or a missing part is no rule.

import type { BasketLine } from "./basket-stock"

export type RuleVariant = {
  id: string
  title?: string | null
  metadata?: Record<string, unknown> | null
  product?: { title?: string | null } | null
}
export type OrderRule = { min: number; step: number }
export type WrongAmount = { code: "below_minimum" | "wrong_step"; message: string }

const whole = (value: unknown) => {
  const n = typeof value === "number" || typeof value === "string" ? Number(value) : NaN
  return Number.isInteger(n) && n > 0 ? n : 1
}

/** The smallest amount that can really be bought: the first one that `step` divides and is not below `min`. */
export function orderRule(variant: RuleVariant): OrderRule {
  const rule = variant.metadata?.cetech_order_rule as { min?: unknown; step?: unknown } | null | undefined
  const step = whole(rule?.step)
  return { step, min: Math.ceil(whole(rule?.min) / step) * step }
}

/** The first variant whose amount in the whole basket breaks its rule, in words a shop can show as they are. */
export function wrongAmount(lines: BasketLine[], variants: RuleVariant[]): WrongAmount | null {
  for (const variant of variants) {
    const amount = lines.reduce((sum, l) => sum + (l.variant_id === variant.id ? Number(l.quantity) : 0), 0)
    const { min, step } = orderRule(variant)
    if (amount <= 0) continue
    const name = variant.product?.title?.trim() ? `"${variant.product.title.trim()}"` : "An item in your basket"
    if (amount < min) return { code: "below_minimum", message: `${name} is sold from ${min}. Your basket has ${amount}.` }
    if (amount % step) {
      const below = Math.floor(amount / step) * step
      return { code: "wrong_step", message: `${name} is sold in steps of ${step}. Choose ${below} or ${below + step} instead of ${amount}.` }
    }
  }
  return null
}
