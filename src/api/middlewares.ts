import { authenticate, defineMiddlewares, errorHandler } from "@medusajs/framework/http"
import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { refreshCartItemsWorkflow } from "@medusajs/medusa/core-flows"
import { bridgeMayCall, bridgeOwned, isBridgeKey, isBridgeUser, markBridgeMade } from "../lib/bridge-access"
import type { BasketLine } from "../lib/basket-stock"
import { refuseMoreThanStock } from "../lib/basket-stock-check"
import { refuseOutsideChannel } from "../lib/channel-guard-check"
import { refuseWrongAmount } from "../lib/order-rule-check"
import { DOLLARS_OUTSIDE_GHANA, dollarsInGhana } from "../lib/delivery-address"
import { lineSellers } from "../lib/cart-sellers"
import { outsideAreaMessage } from "../lib/delivery-area"
import { coreKeys, paystackShops, plansConfig } from "../lib/launch-checks"
import { isMatlao } from "../lib/matlao-plans"
import { MOMO_PROVIDER_ID, type MomoRecord } from "../lib/momo"
import { momoService, oneOrderOnly, refuseMomo, saveReference, takeTransactionId, turnUntilAnswered } from "../lib/momo-store"
import { alreadyPacked, type PackedParcel, type Parcel } from "../lib/same-parcel"
import { isPaid } from "../lib/quantity-prices"
import { hasCore, signedCore, type Core } from "../lib/paystack-core"
import { askCore, keep, NOT_YET, numberOf, singleDivision, type Division } from "../lib/paystack-division"
import { isFromPaystack } from "../lib/paystack-message"
import { shopOfChannel } from "../lib/paystack-reconcile"
import { isInvited, isPerson, openWithoutSecondStep, passedSecondStep, passwordProblem, SECOND_STEP_MESSAGE, secondStepRequired } from "../lib/staff-access"
import { SHOP } from "../scripts/ghana"
import { inTime } from "../lib/delivery-holidays"
import { choicesNow } from "../lib/delivery-promise"
import { promisingOptions } from "../lib/delivery-holidays-store"
import { addressesNamed, channelOf, mayReach, namedIn, withoutOrders, type Reached } from "../lib/shop-scope"
import { refuseUnsold } from "../workflows/hooks/sales-channel-guard"
import { mayUpload, UPLOAD_REFUSED } from "../lib/product-files"
import type { UploadedFile } from "../lib/product-files"
import type { PricedLine } from "../lib/quantity-prices"
import { comparePrices, type Buyer } from "../lib/quantity-prices-run"
import { forShop } from "../lib/shop-view"
import { AlertLimiter, errorText, routeShape, sendAlert } from "../lib/alerts"
import { MemoryCounts, signInGuard } from "../lib/sign-in-limit"
import { RedisCounts } from "../lib/sign-in-redis"
import { recordStaffChange } from "../lib/staff-changes"
import { coreInForce, isNewest } from "../lib/store-core"
import { storeListLimit } from "../lib/store-list-limit"
import { keyMode, toSubunit } from "../modules/matlao-paystack/checks"

// Holds the Commerce Bridge's admin access to its allow-list (see ../lib/bridge-access.ts).
// Medusa's own authentication runs first for /admin routes, so `auth_context` is set here.
// Every other admin (a person in the dashboard, or another key) passes through untouched.

const CACHE_MS = 60_000
const cache = new Map<string, { bridge: boolean; until: number }>()

type Auth = { actor_id?: string; actor_type?: string; mfa_challenge_completed_at?: string | null } | undefined

async function isBridge(req: MedusaRequest, auth: Auth): Promise<boolean> {
  if (!auth?.actor_id || (auth.actor_type !== "api-key" && auth.actor_type !== "user")) return false
  const cacheKey = `${auth.actor_type}:${auth.actor_id}`
  const hit = cache.get(cacheKey)
  if (hit && hit.until > Date.now()) return hit.bridge

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const userOf = async (userId: string | null | undefined) => {
    if (!userId) return null
    const { data } = await query.graph({ entity: "user", fields: ["id", "metadata"], filters: { id: userId } })
    return data[0] ?? null
  }
  let bridge: boolean
  if (auth.actor_type === "api-key") {
    const { data } = await query.graph({
      entity: "api_key",
      fields: ["id", "title", "created_by"],
      filters: { id: auth.actor_id },
      withDeleted: true,
    })
    const key = data[0]
    bridge = isBridgeKey(key, await userOf(key?.created_by))
  } else {
    bridge = isBridgeUser(await userOf(auth.actor_id))
  }
  cache.set(cacheKey, { bridge, until: Date.now() + CACHE_MS })
  return bridge
}

export async function bridgeGuard(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const auth = (req as unknown as { auth_context?: Auth }).auth_context
  let bridge: boolean
  try {
    bridge = await isBridge(req, auth)
  } catch {
    // If it cannot be told who is asking, a key is refused rather than let through.
    if (auth?.actor_type === "api-key") {
      res.status(503).json({ type: "unavailable", message: "Could not check this key's access. Try again." })
      return
    }
    bridge = false
  }
  if (!bridge) {
    recordStaffChange(req, res)
    return next()
  }
  const verdict = bridgeMayCall(req.method, req.originalUrl, req.body)
  if (!verdict.allowed) return void res.status(403).json({ type: "not_allowed", message: verdict.reason })
  if (!(await madeByBridge(req))) {
    return void res.status(403).json({ type: "not_allowed", message: "The Commerce Bridge's key may only use customer groups, price lists and prices it made itself." })
  }
  markBridgeMade(req.method, req.originalUrl, req.body)
  next()
}

/** Whether the Bridge made every customer group, price list and price this request touches. */
async function madeByBridge(req: MedusaRequest): Promise<boolean> {
  const owned = bridgeOwned(req.method, req.originalUrl, req.body)
  if (!owned) return true
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: owned.entity, fields: ["id", "metadata"], filters: { id: owned.ids } })
  if (data.length !== owned.ids.length || !data.every((row) => isBridgeUser(row))) return false
  if (!owned.priceIds.length) return true
  const prices = await req.scope.resolve(Modules.PRICING).listPrices({ price_list_id: owned.ids }, { select: ["id"], take: null })
  const own = new Set(prices.map((price) => price.id))
  return owned.priceIds.every((priceId) => own.has(priceId))
}

/** Only today's staff, and with their second step when it is required (CM-067; the rules are in ../lib/staff-access.ts). */
export async function staffGuard(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const auth = (req as unknown as { auth_context?: Auth }).auth_context
  if (!isPerson(auth)) return next()
  try {
    const [user] = await req.scope.resolve(Modules.USER).listUsers({ id: auth.actor_id }, { select: ["id"], take: 1 })
    if (!user) return void res.status(401).json({ type: "unauthorized", message: "Unauthorized" })
    if (secondStepRequired() && !passedSecondStep(auth) && !openWithoutSecondStep(req.method, req.originalUrl)) {
      return void res.status(403).json({ type: "not_allowed", message: SECOND_STEP_MESSAGE })
    }
    next()
  } catch (error) {
    next(error)
  }
}

/** A sign-in with a password is made only for staff who were invited, and with a password worth having (CM-067). */
export async function staffRegisterGuard(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  if (req.params.auth_provider !== "emailpass") return next()
  try {
    const { email, password } = (req.body ?? {}) as { email?: unknown; password?: unknown }
    const invites = req.params.actor_type === "user" ? await req.scope.resolve(Modules.USER).listInvites({}, { select: ["id", "email", "accepted", "expires_at"], take: null as never }) : []
    if (!isInvited(email, invites)) {
      return void res.status(400).json({ type: "not_allowed", message: "No open invitation for this email address. Use the address the invitation was sent to, or ask for a new invitation." })
    }
    const problem = passwordProblem(password, email)
    if (problem) return void res.status(400).json({ type: "invalid_data", message: problem })
    next()
  } catch (error) {
    next(error)
  }
}

/** The same for a password that replaces a forgotten one. Medusa checks the signed link itself. */
export function staffPasswordGuard(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const { email, password } = (req.body ?? {}) as { email?: unknown; password?: unknown }
  const problem = req.params.auth_provider === "emailpass" ? passwordProblem(password, email) : null
  if (problem) return void res.status(400).json({ type: "invalid_data", message: problem })
  next()
}

// Matlao's plan payments (CM-032): only Matlao's server, with the shared secret, may call them.
export function matlaoGuard(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const config = plansConfig()
  if (!config) return void res.status(503).json({ type: "unavailable", message: "Matlao plan payments are not switched on." })
  if (!isMatlao(req.headers.authorization, config.secret)) return void res.status(401).json({ type: "unauthorized", message: "Unauthorized" })
  next()
}

/**
 * Which shop a Paystack payment is for (CM-035): read from the basket's sales channel, and written
 * over anything the request says. It decides the page the shopper returns to and the payment's
 * label. A plan payment (CM-032) never starts here, so its marks are taken off too.
 *
 * A store of the storefront platform (CM-071) has `core` on its channel, which also says who gets the money. It is
 * read last, after the prices were looked up again. A channel that is a shop of ours as well is refused: nobody could
 * say whose money it is.
 */
export async function paystackShop(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const body = req.body as { provider_id?: unknown; data?: Record<string, unknown> } | undefined
    if (body?.provider_id !== SHOP.paystackProviderId) return next()
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [collection] } = await query.graph({
      entity: "payment_collection",
      fields: ["id", "cart.sales_channel_id", "order.sales_channel_id"],
      filters: { id: req.params.id },
    })
    const found = collection as { cart?: { sales_channel_id?: string | null } | null; order?: { sales_channel_id?: string | null } | null } | undefined
    const channelId = found?.cart?.sales_channel_id ?? found?.order?.sales_channel_id
    const [channel] = channelId ? await req.scope.resolve(Modules.SALES_CHANNEL).listSalesChannels({ id: channelId }) : []
    const [store] = await req.scope.resolve(Modules.STORE).listStores()
    const { purpose: _purpose, matlao_invoice: _invoice, division: _division, ...data } = body.data ?? {}
    const shop = shopOfChannel(channel, store?.default_sales_channel_id, paystackShops())
    body.data = { ...data, shop }
    if (channel && hasCore(channel.metadata)) {
      const core = shop ? null : await coreInForce(req.scope, channel)
      if (!core) {
        req.scope.resolve(ContainerRegistrationKeys.LOGGER).error(`No payment for channel ${channel.id}: ${shop ? `it is ${shop} and a store of the platform at once` : "its `core` is not signed by the platform, or is an older one"} (CM-071)`)
        throw new MedusaError(MedusaError.Types.NOT_ALLOWED, NOT_YET)
      }
      body.data.division = keep(await divided(req, channel.id, core))
    }
    next()
  } catch (error) {
    next(error)
  }
}

/** How this payment is divided (../lib/paystack-division.ts). */
async function divided(req: MedusaRequest, channel: string, core: Core) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [found] } = await query.graph({ entity: "payment_collection", fields: ["id", "amount", "currency_code", "cart.id"], filters: { id: req.params.id } })
  const collection = found as unknown as { id: string; amount: unknown; currency_code: string; cart?: { id: string } | null }
  const currency = collection.currency_code.toUpperCase(), total = toSubunit(collection.amount)
  const going = (division: Division) => ({ ...division, total, returnTo: core.returnTo, label: core.label })
  if (core.kind === "single") return going(singleDivision(core, currency, total))

  const { data: [cart] } = await query.graph({
    entity: "cart",
    // Medusa works out the totals of the lines only when the basket's own total is asked for too.
    fields: [
      "id", "metadata", "total", "items.id", "items.variant_id", "items.product_title", "items.title", "items.total", "items.tax_total",
      "shipping_methods.id", "shipping_methods.name", "shipping_methods.shipping_option_id", "shipping_methods.total", "shipping_methods.tax_total",
    ],
    filters: { id: collection.cart?.id ?? "" },
  }) as { data: any[] }
  if (!cart) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This payment belongs to no basket")
  const { data: options } = await query.graph({ entity: "shipping_option", fields: ["id", "shipping_profile_id"], filters: { id: cart.shipping_methods.map((m: any) => m.shipping_option_id) } })
  return going(await askCore(channel, {
    session: collection.id,
    shop: typeof cart.metadata?.storefront === "string" ? cart.metadata.storefront : null,
    currency,
    total,
    test: keyMode(process.env.PAYSTACK_SECRET_KEY) !== "live",
    lines: cart.items.map((i: any) => ({ id: i.id, variant: i.variant_id ?? null, title: i.product_title || i.title || "", total: numberOf(i.total), tax: numberOf(i.tax_total) })),
    deliveries: cart.shipping_methods.map((m: any) => ({
      id: m.id,
      name: m.name ?? "",
      profile: options.find((o: any) => o.id === m.shipping_option_id)?.shipping_profile_id ?? null,
      total: numberOf(m.total),
      tax: numberOf(m.tax_total),
    })),
  }))
}

/** Remembers a new `core` as soon as the platform writes it, so that the one before it never counts again (CM-071). */
export async function newCoreSeen(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const { id } = req.params
    const core = signedCore({ id, metadata: (req.body as { metadata?: unknown } | undefined)?.metadata }, coreKeys())
    if (core) await isNewest(req.scope, id, core)
    next()
  } catch (error) {
    next(error)
  }
}

/**
 * Looks at the delivery choice once more when a payment starts (CM-044): the address may have moved out
 * of Greater Accra after same-day or next-day delivery was chosen (../workflows/hooks/delivery-area.ts).
 */
export async function deliveryStillFits(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [collection] } = await query.graph({
      entity: "payment_collection",
      fields: ["id", "cart.id", "cart.completed_at", "cart.shipping_address.province", "cart.shipping_methods.shipping_option_id"],
      filters: { id: req.params.id },
    })
    const cart = (collection as { cart?: { completed_at?: unknown; shipping_address?: { province?: string | null } | null; shipping_methods?: ({ shipping_option_id?: string | null } | null)[] | null } | null } | undefined)?.cart
    const region = cart?.shipping_address?.province
    const ids = (cart?.shipping_methods ?? []).map((m) => m?.shipping_option_id).filter((id): id is string => !!id)
    if (!cart || cart.completed_at || !region || !ids.length) return next()
    const { data: options } = await query.graph({ entity: "shipping_option", fields: ["id", "type.code"], filters: { id: ids } })
    for (const option of options as { type?: { code?: string } | null }[]) {
      const message = outsideAreaMessage(option.type?.code, region)
      if (message) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, message)
    }
    next()
  } catch (error) {
    next(error)
  }
}

/**
 * Looks at the whole basket once more when a payment starts, before the shopper pays, because afterwards
 * there is money without goods. A product can be stopped, its amounts can change, goods can sell out, or a
 * pack and its single piece can share too little stock (issue 63), all after the lines were added.
 */
export async function stillSold(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [collection] } = await query.graph({
      entity: "payment_collection",
      fields: ["id", "cart.completed_at", "cart.sales_channel_id", "cart.items.variant_id", "cart.items.quantity"],
      filters: { id: req.params.id },
    })
    const cart = (collection as { cart?: { completed_at?: unknown; sales_channel_id?: string | null; items?: BasketLine[] } | null } | undefined)?.cart
    if (cart && !cart.completed_at) {
      const lines = cart.items ?? []
      await refuseOutsideChannel(req.scope, cart.sales_channel_id, lines.map((l) => l.variant_id), { gone: true })
      await refuseWrongAmount(req.scope, lines)
      await refuseMoreThanStock(req.scope, cart.sales_channel_id, lines)
    }
    next()
  } catch (error) {
    next(error)
  }
}

/**
 * Product pages show the price of their own shop (issue 64). The basket already looks at a price
 * list's rule on `sales_channel_id`; the product addresses give Medusa only the region, currency and
 * customer groups. Runs after Medusa's own middlewares. A key of several channels has no one price.
 */
export function shopPrices(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  const { pricingContext, publishable_key_context } = req as unknown as {
    pricingContext?: Record<string, unknown>
    publishable_key_context?: { sales_channel_ids?: string[] }
  }
  const channels = publishable_key_context?.sales_channel_ids ?? []
  if (pricingContext && channels.length === 1) pricingContext.sales_channel_id = channels[0]
  next()
}

/**
 * The last look at a basket's sellers before the customer pays (CM-037). The Bridge can change a
 * variant's `cetech_sellers` while a basket is open. An item nobody sells here any more is refused.
 * If only the seller changed, the basket is brought up to date and the payment is refused once, so
 * that the shop shows it before asking again. A dollar basket with a delivery or billing address in
 * Ghana is refused here too, because Medusa takes any address when a basket is made. Not at
 * completion: by then the customer has paid.
 */
export async function sellersBeforePayment(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [collection] } = await query.graph({ entity: "payment_collection", fields: ["id", "cart.id", "cart.completed_at", "cart.shipping_address.country_code", "cart.billing_address.country_code"], filters: { id: req.params.id } })
  type Place = { country_code?: string | null } | null
  const cart = (collection as { cart?: { id: string; completed_at?: unknown; shipping_address?: Place; billing_address?: Place } | null } | undefined)?.cart
  if (!cart || cart.completed_at) return next()
  const { sales_channel_id, currency_code, lines } = await lineSellers(cart.id, req.scope)
  if (dollarsInGhana(currency_code, cart.shipping_address?.country_code, cart.billing_address?.country_code)) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, DOLLARS_OUTSIDE_GHANA)
  if (lines.some((l) => l.seller === null)) await refuseUnsold(req.scope, sales_channel_id, currency_code, lines.map((l) => l.variant_id ?? ""))
  if (lines.some((l) => l.metadata)) {
    await refreshCartItemsWorkflow(req.scope).run({ input: { cart_id: cart.id, force_refresh: true } })
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "The seller of an item in this basket has changed. Read the basket again, then start the payment.")
  }
  next()
}

/**
 * Looks a basket's prices up again when a payment starts (issues 64 and 78). A basket keeps the price a
 * line was added at, also when the customer has left a trade group, a sale has ended or ERPNext sent
 * another price. Reading is enough for a basket whose prices are still right. Only one with another price,
 * or with a promotion, is worked out again; if its total changes, this payment is refused once, so that
 * the shop shows the new total first. After this the price stands, also at completion: see
 * ../lib/paid-promotions.ts. Prices set by hand on a line stay (../lib/quantity-prices.ts).
 */
export async function pricesStillStand(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [collection] } = await query.graph({
      entity: "payment_collection",
      fields: [
        "id", "payment_sessions.status", "payment_sessions.payment.canceled_at", "payment_sessions.payment.captured_at", "payment_sessions.payment.amount", "payment_sessions.payment.refunds.amount", "cart.id", "cart.completed_at", "cart.promotions.id", "cart.currency_code", "cart.region_id", "cart.sales_channel_id",
        "cart.customer.id", "cart.customer.groups.id", "cart.items.id", "cart.items.variant_id", "cart.items.product_title", "cart.items.quantity",
        "cart.items.unit_price", "cart.items.is_tax_inclusive", "cart.items.is_custom_price",
      ],
      filters: { id: req.params.id },
    })
    type Cart = Buyer & { id: string; completed_at?: unknown; promotions?: unknown[]; items?: PricedLine[] }
    const { cart, payment_sessions: sessions } = (collection ?? {}) as unknown as { cart?: Cart | null; payment_sessions?: Parameters<typeof isPaid>[0] }
    if (!cart || cart.completed_at || isPaid(sessions ?? [])) return next()

    const { currency_code, region_id, sales_channel_id, customer } = cart
    const { changed, gone } = await comparePrices(req.scope, { currency_code, region_id, sales_channel_id, customer }, cart.items ?? [])
    if (gone) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `${gone.product_title ? `"${gone.product_title}"` : "An item in this basket"} has no price any more. Take it out of the basket, then start the payment.`, "no_price")
    }
    const read = async () => {
      const { data: [found] } = await query.graph({ entity: "cart", fields: ["id", "total", "items.requires_shipping", "shipping_methods.id"], filters: { id: cart.id } })
      const { total, items, shipping_methods } = found as unknown as { total: unknown; items?: ({ requires_shipping?: boolean } | null)[]; shipping_methods?: unknown[] }
      return { total: Number(total ?? 0), undelivered: !!items?.some((item) => item?.requires_shipping) && !shipping_methods?.length }
    }
    // Medusa finds a missing delivery choice only at completion, when the customer has paid.
    const refuseUndelivered = (undelivered: boolean) => {
      if (undelivered) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This basket has no delivery choice, or the chosen one is no longer offered. Choose the delivery again, then start the payment.", "no_delivery")
    }
    const before = await read()
    refuseUndelivered(before.undelivered)
    if (!changed && !cart.promotions?.length) return next()

    await refreshCartItemsWorkflow(req.scope).run({ input: { cart_id: cart.id, force_refresh: true } })
    const after = await read()
    // Working it out again takes off a delivery choice that staff have switched off.
    refuseUndelivered(after.undelivered)
    if (after.total !== before.total) {
      const why = changed ? "The price of an item in this basket has changed" : "An offer in this basket has changed or ended"
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `${why}. Read the basket again to see the new total, then start the payment.`, "total_changed")
    }
    next()
  } catch (error) {
    next(error)
  }
}

/**
 * Keeps an order paid by manual MoMo small, and one at a time for each person (CM-045). Looked at when
 * the payment starts, and again when the order is placed (momoMayPlace), because a basket can change in
 * between. No money has moved at either moment.
 */
export async function momoMayStart(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    if ((req.body as { provider_id?: unknown } | undefined)?.provider_id !== MOMO_PROVIDER_ID) return next()
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [collection] } = await query.graph({ entity: "payment_collection", fields: ["id", "cart.id"], filters: { id: req.params.id } })
    const cartId = (collection as { cart?: { id: string } | null } | undefined)?.cart?.id
    if (cartId) await refuseMomo(req.scope, cartId)
    next()
  } catch (error) {
    next(error)
  }
}

// The same check when the order is placed. Its own function, so that it does not depend on how the address is written.
export async function momoMayPlace(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [cart] } = await query.graph({ entity: "cart", fields: ["id", "payment_collection.payment_sessions.provider_id"], filters: { id: req.params.id } })
    const sessions = (cart as { payment_collection?: { payment_sessions?: ({ provider_id?: string } | null)[] } | null } | undefined)?.payment_collection?.payment_sessions ?? []
    if (sessions.some((session) => session?.provider_id === MOMO_PROVIDER_ID)) await refuseMomo(req.scope, req.params.id)
    next()
  } catch (error) {
    next(error)
  }
}

// A shop's key reaches only its own shop's baskets, orders and payments (../lib/shop-scope.ts). Another
// shop's id gets the same answer as an id nobody has.
type ShopRequest = MedusaRequest & { publishable_key_context?: { sales_channel_ids: string[] } }

async function refuseOtherShops(req: MedusaRequest, asked: Reached[]) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  for (const { entity, id } of asked) {
    const fields = entity === "payment_collection" ? ["id", "cart.sales_channel_id", "order.sales_channel_id"] : ["id", "sales_channel_id"]
    const { data: [record] } = await query.graph({ entity, fields, filters: { id } })
    if (!mayReach(channelOf(record as never), (req as ShopRequest).publishable_key_context?.sales_channel_ids)) {
      throw new MedusaError(MedusaError.Types.NOT_FOUND, `${entity === "cart" ? "Cart" : entity === "order" ? "Order" : "Payment collection"} with id: ${id} was not found`)
    }
  }
}

/**
 * For a route with the record's id in its path, as the named parameter. "lookup" under /store/orders is
 * no id: finding a guest's order (../lib/order-lookup.ts) looks only in the key's own shop by itself.
 */
export const ownShop = (entity: Reached["entity"], param = "id") => (req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) =>
  entity === "order" && req.params[param] === "lookup" ? next() : refuseOtherShops(req, [{ entity, id: req.params[param] }]).then(() => next(), next)

/** For a route that names a basket or an order in its query or body. */
export const ownShopNamed = (req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) =>
  refuseOtherShops(req, namedIn(req)).then(() => next(), next)

/** A basket's address may be named by id only when it is this basket's own; a new basket has none yet. */
export async function ownAddress(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const named = addressesNamed(req.body)
    if (!named.length) return next()
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [cart] } = req.params.id
      ? await query.graph({ entity: "cart", fields: ["id", "shipping_address_id", "billing_address_id"], filters: { id: req.params.id } })
      : { data: [] }
    const own = cart as { shipping_address_id?: string | null; billing_address_id?: string | null } | undefined
    const unknown = named.find((id) => id !== own?.shipping_address_id && id !== own?.billing_address_id)
    if (unknown) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Address with id: ${unknown} was not found`)
    next()
  } catch (error) {
    next(error)
  }
}

/**
 * Medusa's own "Capture payment" takes the same turn as staff's decision on a MoMo
 * payment (CM-056), so that Medusa's own checks see how that decision ended.
 */
export async function momoCaptureTurn(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [found] } = await query.graph({ entity: "payment", fields: ["id", "provider_id", "payment_collection.order.id"], filters: { id: req.params.id } })
    const payment = found as { provider_id?: string; payment_collection?: { order?: { id: string } | null } | null } | undefined
    const orderId = payment?.provider_id === MOMO_PROVIDER_ID ? payment.payment_collection?.order?.id : undefined
    if (!orderId) return next()
    await turnUntilAnswered(req.scope, orderId, res, async () => {
      // The shopper's transaction ID counts here as it does under MoMo payments: for one order only (CM-050).
      const [record] = (await momoService(req.scope).listMomoPayments({ order_id: orderId })) as unknown as MomoRecord[]
      if (record?.transaction_id) {
        const other = await takeTransactionId(req.scope, record, record.transaction_id)
        if (other) return void res.status(409).json({ type: "duplicate_error", message: oneOrderOnly(other, record.transaction_id) })
        await saveReference(req.scope, req.params.id, record.transaction_id)
      }
      next()
    })
  } catch (error) {
    if (!res.headersSent) next(error)
  }
}

/**
 * Changes to one order take turns (CM-068): cancel, pack, send, deliver. Each one sees what the one before
 * it did.
 */
export async function orderTurn(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  try {
    await turnUntilAnswered(req.scope, req.params.id, res, next)
  } catch (error) {
    if (!res.headersSent) next(error)
  }
}

/** The same for a refund, whose address names the payment. */
export async function refundTurn(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const { data: [found] } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "payment", fields: ["id", "payment_collection.order.id"], filters: { id: req.params.id } })
    const order = (found as { payment_collection?: { order?: { id: string } | null } | null } | undefined)?.payment_collection?.order
    await turnUntilAnswered(req.scope, order?.id ?? req.params.id, res, next)
  } catch (error) {
    if (!res.headersSent) next(error)
  }
}

/**
 * The Bridge asks again when it got no answer. If the order already has this very parcel (the same Delivery
 * Note, place and pieces), it gets the order as it is, not an error (CM-068). Runs inside `orderTurn`.
 */
export async function sameParcel(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const asked = req.validatedBody as Parcel
    if (!asked?.metadata?.erpnext_delivery_note) return next()
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [order] } = await query.graph({ entity: "order", fields: ["id", "fulfillments.location_id", "fulfillments.canceled_at", "fulfillments.metadata", "fulfillments.items.line_item_id", "fulfillments.items.quantity"], filters: { id: req.params.id } })
    if (!alreadyPacked(asked, (order as unknown as { fulfillments?: PackedParcel[] } | undefined)?.fulfillments ?? [])) return next()
    const { data: [answer] } = await query.graph({ entity: "order", fields: req.queryConfig.fields, filters: { id: req.params.id } })
    res.status(200).json({ order: answer })
  } catch (error) {
    next(error)
  }
}

/**
 * The delivery choices as they stand now (CM-048, CM-060): next-day and same-day say their hours, their
 * days without delivery and the day they arrive when paid now, and same-day is left out while it can't
 * arrive today. If that can't be worked out, the choices go out as Medusa made them.
 */
export function choicesForNow(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const send = res.json.bind(res)
  res.json = ((body: any) => {
    const options = body?.shipping_options
    if (!Array.isArray(options) || !options.length) return send(body)
    // Which shop and which country, for a company whose hours ERPNext sends (CM-064).
    const place = async () => {
      const cart = await req.scope.resolve(Modules.CART).retrieveCart(String(req.query.cart_id), { select: ["id", "sales_channel_id"], relations: ["shipping_address"] })
      return { channel: cart.sales_channel_id, country: cart.shipping_address?.country_code }
    }
    inTime(promisingOptions(req.scope, options.map((o: any) => o.id), place))
      .then((facts) => ({ ...body, shipping_options: choicesNow(options, facts) }))
      .catch((error) => {
        req.scope.resolve(ContainerRegistrationKeys.LOGGER).error(`Delivery choices sent without their hours and closed days: ${(error as Error).message}`)
        return body
      })
      .then(send)
      .catch(next)
    return res
  }) as typeof res.json
  next()
}

/** A signed-in customer's list of orders: this shop's only. Runs after Medusa has read the filters. */
export function ownShopList(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  req.filterableFields = { ...req.filterableFields, sales_channel_id: (req as ShopRequest).publishable_key_context?.sales_channel_ids ?? [] }
  next()
}

/** A customer's record without their orders: the list above gives them, for one shop. */
export function customerWithoutOrders(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  if (req.queryConfig?.fields) req.queryConfig.fields = withoutOrders(req.queryConfig.fields)
  next()
}

/**
 * Payment messages (CM-062): only Paystack's own are taken, by their signature. Paystack sends a refused
 * message again for three days.
 */
export function paymentMessageGuard(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const provider = String(req.params.provider ?? "").replace(/^pp_/, "")
  if (`pp_${provider}` !== SHOP.paystackProviderId) return void res.status(404).json({ type: "not_found", message: "No payment messages are taken here." })
  if (!isFromPaystack(req.rawBody, req.headers["x-paystack-signature"], process.env.PAYSTACK_SECRET_KEY)) {
    return void res.status(401).json({ type: "unauthorized", message: "This message is not signed by Paystack." })
  }
  next()
}

// No shop moves orders between customers, so asking is closed (CM-036).
export function noOrderTransfer(_req: MedusaRequest, res: MedusaResponse) {
  res.status(400).json({ type: "not_allowed", message: "Orders are not moved between customers." })
}

// Staff make returns in the admin, after the customer has written to the shop (CM-049).
export function noStoreReturn(_req: MedusaRequest, res: MedusaResponse) {
  res.status(400).json({ type: "not_allowed", message: "Returns are arranged with the shop's staff." })
}

/** A payment that has started is not changed. A shop starts it again, and everything is checked again. */
export function noSessionChange(_req: MedusaRequest, res: MedusaResponse) {
  res.status(400).json({ type: "not_allowed", message: "Start the payment again instead of changing it." })
}

/** Medusa Admin takes no product files, only lists (CM-046, ../lib/product-files.ts). */
export function noProductFiles(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  // Medusa has read a sent file into `files` by now; a request for an upload address names it in the body.
  const sent = (req as unknown as { files?: UploadedFile[] }).files
  const asked = req.body as { originalname?: unknown; mime_type?: unknown } | undefined
  const files = sent ?? (asked?.originalname ? [{ originalname: asked.originalname, mimetype: asked.mime_type }] : undefined)
  if (mayUpload(files)) return next()
  res.status(400).json({ type: "not_allowed", message: UPLOAD_REFUSED })
}

/** A shop reads its own words, pictures and sellers of a product, not another shop's (CM-057, ../lib/shop-view.ts). */
export function ownShopView(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const channels = (req as unknown as { publishable_key_context?: { sales_channel_ids?: string[] } }).publishable_key_context?.sales_channel_ids ?? []
  const send = res.json.bind(res)
  res.json = ((body: unknown) => send(forShop(body, channels))) as typeof res.json
  next()
}

// Medusa's own error handler answers as before; afterwards a server error (5xx) is reported to
// ALERT_WEBHOOK_URL when it is set (../lib/alerts.ts, docs/handover/MONITORING.md).
const medusaErrorHandler = errorHandler()
const limiter = new AlertLimiter()

export function alertingErrorHandler(error: unknown, req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction): void | Promise<void> {
  const answered = medusaErrorHandler(error as never, req, res, next) as void | Promise<void>
  try {
    const url = process.env.ALERT_WEBHOOK_URL
    if (url && res.statusCode >= 500) {
      const route = routeShape(req.originalUrl ?? req.url ?? "")
      const what = errorText(error)
      if (limiter.allow(`${req.method} ${route} ${what}`)) {
        const where = process.env.MEDUSA_ENV || "medusa"
        void sendAlert(url, `[CETECH Medusa ${where}] ${res.statusCode} on ${req.method} ${route}\n${what}\nSee the medusa service's log for the full error.`)
      }
    }
  } catch { /* an alert must never change the answer */ }
  return answered
}

const signInCounts = [...(process.env.REDIS_URL ? [new RedisCounts(process.env.REDIS_URL)] : []), new MemoryCounts()]

export default defineMiddlewares({
  routes: [
    { matcher: "/auth/:actor_type/:auth_provider", middlewares: [signInGuard(signInCounts)] },
    { matcher: "/store*", middlewares: [storeListLimit] },
    { matcher: "/admin/uploads", methods: ["POST"], middlewares: [noProductFiles] },
    { matcher: "/admin/uploads/presigned-urls", methods: ["POST"], middlewares: [noProductFiles] },
    { matcher: "/admin/sales-channels/:id", methods: ["POST"], middlewares: [newCoreSeen] },
    { matcher: "/admin/payments/:id/capture", methods: ["POST"], middlewares: [momoCaptureTurn] },
    { matcher: "/admin/payments/:id/refund", methods: ["POST"], middlewares: [refundTurn] },
    ...["cancel", "fulfillments", "fulfillments/:fulfillment_id/cancel", "fulfillments/:fulfillment_id/shipments", "fulfillments/:fulfillment_id/mark-as-delivered"].map((change) => (
      { matcher: `/admin/orders/:id/${change}`, methods: ["POST" as const], middlewares: [orderTurn] }
    )),
    { matcher: "/admin/orders/:id/fulfillments", methods: ["POST"], middlewares: [sameParcel] },
    { matcher: "/admin*", middlewares: [staffGuard, bridgeGuard] },
    { matcher: "/rbac*", middlewares: [staffGuard] }, // Medusa's roles; not there while that feature is off
    { matcher: "/auth/:actor_type/:auth_provider/register", methods: ["POST"], middlewares: [staffRegisterGuard] },
    { matcher: "/auth/:actor_type/:auth_provider/update", methods: ["POST"], middlewares: [staffPasswordGuard] },
    { matcher: "/matlao*", middlewares: [matlaoGuard] },
    // Without methods: these cover every method, and every route below the path.
    { matcher: "/store/carts/:id", middlewares: [ownShop("cart")] },
    { matcher: "/store/orders/:id", middlewares: [ownShop("order")] },
    { matcher: "/store/momo/:order_id", middlewares: [ownShop("order", "order_id")] },
    { matcher: "/store/payment-collections/:id", middlewares: [ownShop("payment_collection")] },
    { matcher: "/store/payment-collections", middlewares: [ownShopNamed] },
    { matcher: "/store/shipping-options", middlewares: [ownShopNamed] },
    { matcher: "/store/carts", methods: ["POST"], middlewares: [ownAddress] },
    { matcher: "/store/carts/:id", methods: ["POST"], middlewares: [ownAddress] },
    { matcher: "/store/orders", methods: ["GET"], middlewares: [ownShopList] },
    { matcher: "/store/customers", methods: ["POST"], middlewares: [customerWithoutOrders] },
    { matcher: "/store/customers/me", methods: ["GET", "POST"], middlewares: [customerWithoutOrders] },
    { matcher: "/store/customers/me/addresses", methods: ["POST"], middlewares: [customerWithoutOrders] },
    { matcher: "/store/customers/me/addresses/:address_id", methods: ["POST", "DELETE"], middlewares: [customerWithoutOrders] },
    { matcher: "/store/payment-collections/:id/payment-sessions", methods: ["POST"], middlewares: [momoMayStart, stillSold, sellersBeforePayment, deliveryStillFits, pricesStillStand, paystackShop] },
    { matcher: "/store/payment-collections/:id/payment-sessions/:session_id", methods: ["POST"], middlewares: [noSessionChange] },
    { matcher: "/store/carts/:id/complete", methods: ["POST"], middlewares: [momoMayPlace] },
    { matcher: "/store/shipping-options", methods: ["GET"], middlewares: [choicesForNow] },
    ...["/store/products", "/store/products/:id", "/store/product-variants", "/store/product-variants/:id"].map((matcher) => (
      { matcher, methods: ["GET" as const], middlewares: [shopPrices] }
    )),
    // A guest gets the public steps, so signing in is not needed.
    { matcher: "/store/quantity-prices", methods: ["GET"], middlewares: [authenticate("customer", ["session", "bearer"], { allowUnauthenticated: true })] },
    ...["/store/products", "/store/products/:id", "/store/product-variants", "/store/product-variants/:id"].map((matcher) => ({ matcher, methods: ["GET" as const], middlewares: [ownShopView] })),
    { matcher: "/hooks/payment/:provider", methods: ["POST"], middlewares: [paymentMessageGuard] },
    { matcher: "/store/orders/:id/transfer/request", middlewares: [noOrderTransfer] },
    { matcher: "/store/returns", middlewares: [noStoreReturn] },
    // A MoMo screenshot is up to 3 MB, sent as base64 (CM-033).
    { matcher: "/store/momo/:order_id/proof", methods: ["POST"], bodyParser: { sizeLimit: "5mb" } },
  ],
  errorHandler: alertingErrorHandler,
})
