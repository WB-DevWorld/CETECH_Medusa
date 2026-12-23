import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import {
  completeCartWorkflow,
  createCartWorkflow,
  createPaymentCollectionForCartWorkflow,
  createPaymentSessionsWorkflow,
} from "@medusajs/medusa/core-flows"
import { PLAN_PAYMENT_MODULE } from "../modules/matlao-plan-payment"
import type MatlaoPlanPaymentService from "../modules/matlao-plan-payment/service"
import { chargeMatches, paymentMode, type PaystackMode, type PaystackTransaction } from "../modules/matlao-paystack/checks"
import { GHANA, SHOP } from "../scripts/ghana"
import { PLANS_CHANNEL, PLAN_PURPOSE, planPaymentStatus, planSku, samePayment, type PlanPaymentRequest, type PlanPaymentStatus } from "./matlao-plans"

// The part of Matlao's plan payments that needs Medusa (see ./matlao-plans.ts).

type Row = Awaited<ReturnType<MatlaoPlanPaymentService["retrieveMatlaoPlanPayment"]>>

export type PlanPaymentView = {
  invoice_id: string
  status: PlanPaymentStatus
  plan: string
  interval: string
  kind: string
  amount_minor: number
  currency: string
  /** Paystack's hosted page, while the payment is waiting. */
  payment_url: string | null
  /** Paystack's reference; it is also what Paystack adds to the return address. */
  reference: string | null
  /** Test money or real money. Null while no payment page was made, or when it is not known. */
  payment_mode: PaystackMode | null
  order: { id: string; display_id: number } | null
  captured_minor: number
  refunded_minor: number
}

const major = (value: any): number => Number(value?.numeric ?? value ?? 0)
const minor = (value: any): number => Math.round(major(value) * 100) || 0
const service = (container: MedusaContainer) => container.resolve<MatlaoPlanPaymentService>(PLAN_PAYMENT_MODULE)

async function rowOf(container: MedusaContainer, invoiceId: string): Promise<Row | undefined> {
  const [row] = await service(container).listMatlaoPlanPayments({ invoice_id: invoiceId })
  return row
}

async function factsOf(container: MedusaContainer, row: Row) {
  if (!row.cart_id) return { collection: null, session: null, order: null }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [cart] } = await query.graph({
    entity: "cart",
    fields: ["id", "payment_collection.id", "payment_collection.captured_amount", "payment_collection.refunded_amount", "payment_collection.payment_sessions.*"],
    filters: { id: row.cart_id },
  })
  const { data: [link] } = await query.graph({ entity: "order_cart", fields: ["order.id", "order.display_id", "order.status"], filters: { cart_id: row.cart_id } })
  const collection = (cart as any)?.payment_collection ?? null
  const session = (collection?.payment_sessions ?? []).find((s: any) => s?.provider_id === SHOP.paystackProviderId) ?? null
  return { collection, session, order: (link as any)?.order ?? null }
}

type Facts = Awaited<ReturnType<typeof factsOf>>

function viewOf(row: Row, facts: Facts, paystack: { paid: boolean; matches: boolean } | null = null): PlanPaymentView {
  const captured = minor(facts.collection?.captured_amount)
  const refunded = minor(facts.collection?.refunded_amount)
  const status = planPaymentStatus({ amountMinor: row.amount_minor, order: facts.order, capturedMinor: captured, refundedMinor: refunded, paystack })
  return {
    invoice_id: row.invoice_id, status, plan: row.plan, interval: row.interval, kind: row.kind, amount_minor: row.amount_minor, currency: row.currency,
    payment_url: status === "awaiting_payment" ? facts.session?.data?.paystackTxAuthorizationUrl ?? null : null,
    reference: facts.session?.data?.paystackTxRef ?? null,
    payment_mode: paymentMode(facts.session?.data),
    order: facts.order ? { id: facts.order.id, display_id: Number(facts.order.display_id) } : null,
    captured_minor: captured, refunded_minor: refunded,
  }
}

/** What Medusa holds for an invoice, or null. Reads only. */
export async function readPlanPayment(container: MedusaContainer, invoiceId: string): Promise<PlanPaymentView | null> {
  const row = await rowOf(container, invoiceId)
  return row ? viewOf(row, await factsOf(container, row)) : null
}

/** The invoice a cart was made for, or null when the cart is not a plan payment's. */
export async function invoiceOfCart(container: MedusaContainer, cartId: string): Promise<string | null> {
  const [row] = await service(container).listMatlaoPlanPayments({ cart_id: cartId })
  return row?.invoice_id ?? null
}

async function makeCart(container: MedusaContainer, asked: PlanPaymentRequest): Promise<string> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const [channel] = await container.resolve(Modules.SALES_CHANNEL).listSalesChannels({ name: PLANS_CHANNEL })
  const [region] = await container.resolve(Modules.REGION).listRegions({ name: GHANA.regionName })
  const { data: [variant] } = await query.graph({ entity: "product_variant", fields: ["id", "product.id"], filters: { sku: planSku(asked.plan) } })
  if (!channel || !region || !variant) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `The plan ${asked.plan} is not set up in Medusa (SKU ${planSku(asked.plan)}): run src/scripts/matlao-plans.ts.`)
  }
  const price = asked.amount_minor / 100
  // The country is what Medusa works the tax out from. No street or town: nothing is delivered.
  const address = { first_name: asked.name ?? "Matlao member", country_code: GHANA.country }
  const { result: cart } = await createCartWorkflow(container).run({
    input: {
      region_id: region.id, sales_channel_id: channel.id, currency_code: GHANA.currency, email: asked.email,
      shipping_address: address, billing_address: address,
      metadata: { matlao_plan_invoice: asked.invoice_id },
      items: [{
        variant_id: variant.id, quantity: 1, unit_price: price, is_tax_inclusive: true, requires_shipping: false, is_discountable: false,
        metadata: { matlao_plan: asked.plan, matlao_interval: asked.interval, matlao_kind: asked.kind, matlao_plan_invoice: asked.invoice_id },
      }] as never,
    },
  })
  const { data: [made] } = await query.graph({ entity: "cart", fields: ["id", "total"], filters: { id: cart.id } })
  if (minor(made?.total) !== asked.amount_minor) {
    throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, `The plan's cart came to ${major(made?.total)}, not ${price}. Nothing was charged.`)
  }
  return cart.id
}

/**
 * Starts the payment of one Matlao invoice, once. Asked again for the same invoice it answers the
 * payment it already has, so a retry never makes a second Paystack page; another amount is refused.
 */
export async function startPlanPayment(container: MedusaContainer, asked: PlanPaymentRequest): Promise<PlanPaymentView> {
  const plans = service(container)
  return container.resolve(Modules.LOCKING).execute(`matlao-plan:${asked.invoice_id}`, async () => {
    let row = await rowOf(container, asked.invoice_id)
    if (row && !samePayment(row as never, asked)) {
      throw new MedusaError(MedusaError.Types.CONFLICT, "This invoice was already sent with another plan or amount. Make a new invoice.")
    }
    if (!row) {
      const { invoice_id, plan, interval, kind, amount_minor, currency } = asked
      row = await plans.createMatlaoPlanPayments({ invoice_id, plan, interval, kind, amount_minor, currency })
    }
    if (!row.cart_id) row = await plans.updateMatlaoPlanPayments({ id: row.id, cart_id: await makeCart(container, asked) })
    let facts = await factsOf(container, row)
    if (!facts.order && !facts.session?.data?.paystackTxAuthorizationUrl) {
      if (!facts.collection) {
        await createPaymentCollectionForCartWorkflow(container).run({ input: { cart_id: row.cart_id as string } })
        facts = await factsOf(container, row)
      }
      await createPaymentSessionsWorkflow(container).run({
        input: { payment_collection_id: facts.collection.id, provider_id: SHOP.paystackProviderId, data: { email: asked.email, purpose: PLAN_PURPOSE, matlao_invoice: asked.invoice_id } },
      })
      facts = await factsOf(container, row)
    }
    return viewOf(row, facts)
  }, { timeout: 30 })
}

async function askPaystack(reference: string): Promise<PaystackTransaction> {
  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }, signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, `Paystack answered ${res.status} to the payment check`)
  return ((await res.json()) as { data?: PaystackTransaction }).data ?? {}
}

/**
 * Asks Paystack about a waiting payment and makes the order when it is paid. Paystack's webhook
 * normally does this first; this covers a webhook that is late or lost. Medusa's cart completion
 * verifies with Paystack again and makes one order however often it runs.
 */
export async function checkPlanPayment(container: MedusaContainer, invoiceId: string): Promise<PlanPaymentView | null> {
  const row = await rowOf(container, invoiceId)
  if (!row) return null
  const facts = await factsOf(container, row)
  const reference = facts.session?.data?.paystackTxRef
  if (facts.order || !reference) return viewOf(row, facts)
  const tx = await askPaystack(reference)
  const paid = tx.status === "success"
  const matches = paid && chargeMatches(facts.session.data, tx).ok
  if (matches) {
    try {
      await completeCartWorkflow(container).run({ input: { id: row.cart_id as string } })
    } catch (e) {
      // Paid but no order yet: the answer says "confirming", and the paid-without-order alert covers it.
      container.resolve(ContainerRegistrationKeys.LOGGER).warn(`matlao-plans: invoice ${invoiceId} is paid, but its order could not be made: ${(e as Error).message}`)
    }
  }
  return viewOf(row, await factsOf(container, row), { paid, matches })
}
