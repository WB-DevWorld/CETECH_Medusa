import { defineMiddlewares, errorHandler } from "@medusajs/framework/http"
import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { refreshCartItemsWorkflow } from "@medusajs/medusa/core-flows"
import { bridgeMayCall, bridgeOwned, isBridgeKey, isBridgeUser, markBridgeMade } from "../lib/bridge-access"
import type { BasketLine } from "../lib/basket-stock"
import { refuseMoreThanStock } from "../lib/basket-stock-check"
import { plansConfig } from "../lib/launch-checks"
import { isMatlao } from "../lib/matlao-plans"
import { MOMO_PROVIDER_ID } from "../lib/momo"
import { refuseMomo } from "../lib/momo-store"
import { shopOfChannel } from "../lib/paystack-reconcile"
import { SHOP } from "../scripts/ghana"
import { AlertLimiter, errorText, routeShape, sendAlert } from "../lib/alerts"

// Holds the Commerce Bridge's admin access to its allow-list (see ../lib/bridge-access.ts).
// Medusa's own authentication runs first for /admin routes, so `auth_context` is set here.
// Every other admin (a person in the dashboard, or another key) passes through untouched.

const CACHE_MS = 60_000
const cache = new Map<string, { bridge: boolean; until: number }>()

type Auth = { actor_id?: string; actor_type?: string } | undefined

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
    return next()
  }
  if (!bridge) return next()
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
 */
export async function paystackShop(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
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
  const { purpose: _purpose, matlao_invoice: _invoice, ...data } = body.data ?? {}
  body.data = { ...data, shop: shopOfChannel(channel, store?.default_sales_channel_id) }
  next()
}

/**
 * Looks at the whole basket's stock once more when a payment starts (issue 63): goods can sell out,
 * or a pack and its single piece can share too little stock, after the lines were added. Refused
 * here, before the shopper pays, because afterwards there is money without goods.
 */
export async function startsWithinStock(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [collection] } = await query.graph({
      entity: "payment_collection",
      fields: ["id", "cart.sales_channel_id", "cart.items.variant_id", "cart.items.quantity"],
      filters: { id: req.params.id },
    })
    const cart = (collection as { cart?: { sales_channel_id?: string | null; items?: BasketLine[] } | null } | undefined)?.cart
    if (cart) await refuseMoreThanStock(req.scope, cart.sales_channel_id, cart.items ?? [])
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
 * Works out a basket with a promotion once more when a payment starts (issue 78). If the total
 * changes, because the offer ended or ran out, this payment is refused once, so that the shop shows
 * the new total first. After this the price stands: see ../lib/paid-promotions.ts.
 */
export async function offersStillStand(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [collection] } = await query.graph({
      entity: "payment_collection",
      fields: ["id", "cart.id", "cart.completed_at", "cart.promotions.id"],
      filters: { id: req.params.id },
    })
    const cart = (collection as { cart?: { id: string; completed_at?: unknown; promotions?: unknown[] } | null } | undefined)?.cart
    if (!cart || cart.completed_at || !cart.promotions?.length) return next()
    const total = async () => {
      const { data: [found] } = await query.graph({ entity: "cart", fields: ["id", "total"], filters: { id: cart.id } })
      return Number((found as { total?: unknown } | undefined)?.total ?? 0)
    }
    const before = await total()
    await refreshCartItemsWorkflow(req.scope).run({ input: { cart_id: cart.id, force_refresh: true } })
    if ((await total()) !== before) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "An offer in this basket has changed or ended. Read the basket again to see the new total, then start the payment.")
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

// Medusa 2.24.0 lets one customer ask for another's order and shows it to them (CVE-2026-154363, fixed
// in 2.24.2). No shop moves orders between customers, so asking is closed (CM-036).
export function noOrderTransfer(_req: MedusaRequest, res: MedusaResponse) {
  res.status(400).json({ type: "not_allowed", message: "Orders are not moved between customers." })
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

export default defineMiddlewares({
  routes: [
    { matcher: "/admin*", middlewares: [bridgeGuard] },
    { matcher: "/matlao*", middlewares: [matlaoGuard] },
    { matcher: "/store/payment-collections/:id/payment-sessions", methods: ["POST"], middlewares: [momoMayStart, startsWithinStock, offersStillStand, paystackShop] },
    { matcher: "/store/carts/:id/complete", methods: ["POST"], middlewares: [momoMayPlace] },
    ...["/store/products", "/store/products/:id", "/store/product-variants", "/store/product-variants/:id"].map((matcher) => (
      { matcher, methods: ["GET" as const], middlewares: [shopPrices] }
    )),
    { matcher: "/store/orders/:id/transfer/request", middlewares: [noOrderTransfer] },
    // A MoMo screenshot is up to 3 MB, sent as base64 (CM-033).
    { matcher: "/store/momo/:order_id/proof", methods: ["POST"], bodyParser: { sizeLimit: "5mb" } },
  ],
  errorHandler: alertingErrorHandler,
})
