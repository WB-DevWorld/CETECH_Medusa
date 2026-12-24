import PromotionModule from "@medusajs/medusa/promotion"
import { MedusaError } from "@medusajs/framework/utils"

// A customer who has paid gets the order, also when a promotion ended or ran out while the payment
// page was open (issue 78). Medusa counts a promotion's use while it makes the order, and refuses the
// whole order when the promotion is no longer active or its limit or budget is used up. By then the
// money is at Paystack. Here that refusal becomes a count above the limit. Whether a promotion may
// still be used is decided earlier: when it is put in the basket, and once more when a payment
// starts (offersStillStand in ../api/middlewares.ts).
//
// This leans on private parts of Medusa's promotion module (seen in 2.24.3). scripts/smoke-promotions.mjs
// shows whether it still works after an update.

type Use = { code: string; amount: unknown }
type Budget = { id: string; type: string; used: unknown; attribute?: string | null }
type Promotion = { id: string; code: string; used: number | null; limit: number | null; campaign?: { budget?: Budget | null } | null }
type Service = {
  registerUsage: (uses: Use[], who: unknown, context?: unknown) => Promise<void>
  promotionService_: { list: (filters: object, config?: object, context?: unknown) => Promise<Promotion[]> }
  campaignBudgetService_: { update: (rows: Budget[], context?: unknown) => Promise<unknown> }
}

/** The promotion as the count needs it, with nothing left to refuse. */
function withoutLimits({ id, code, used, limit, campaign }: Promotion) {
  const budget = campaign?.budget
  return {
    id, code, used,
    // Medusa counts uses only where the limit is a number.
    limit: typeof limit === "number" ? Infinity : null,
    campaign: budget ? { budget: { id: budget.id, type: budget.type, used: budget.used, attribute: budget.attribute, limit: null } } : null,
  }
}

const service = (PromotionModule as unknown as { service: { prototype: Service } }).service.prototype
const registerUsage = service.registerUsage

service.registerUsage = async function (this: Service, uses, who, context) {
  try {
    return await registerUsage.call(this, uses, who, context)
  } catch (error) {
    if ((error as MedusaError)?.type !== MedusaError.Types.NOT_ALLOWED) throw error
    // A promotion that was deleted has nothing left to count.
    const codes = uses.map((use) => use.code).filter(Boolean)
    const known = new Set((await this.promotionService_.list({ code: codes }, { select: ["code"] })).map((promotion) => promotion.code))
    const counting: Service = Object.create(this, {
      listActivePromotions_: {
        value: async (filters: object, config: object, shared: unknown) => (await this.promotionService_.list(filters, config, shared)).map(withoutLimits),
      },
      // Only the count is written: the limit above is not the real one.
      campaignBudgetService_: {
        value: { update: (rows: Budget[], shared: unknown) => this.campaignBudgetService_.update(rows.map(({ id, used }) => ({ id, used }) as Budget), shared) },
      },
    })
    await registerUsage.call(counting, uses.filter((use) => known.has(use.code)), who, context)
    console.warn(`promotions: ${(error as Error).message} The customer had already started paying, so the order is made and the use is counted.`)
  }
}
