import { defineMiddlewares, errorHandler } from "@medusajs/framework/http"
import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { refreshCartItemsWorkflow } from "@medusajs/medusa/core-flows"
import { bridgeMayCall, isBridgeKey, isBridgeUser } from "../lib/bridge-access"
import { DOLLARS_OUTSIDE_GHANA, dollarsInGhana } from "../lib/delivery-address"
import { lineSellers } from "../lib/cart-sellers"
import { plansConfig } from "../lib/launch-checks"
import { isMatlao } from "../lib/matlao-plans"
import { shopOfChannel } from "../lib/paystack-reconcile"
import { SHOP } from "../scripts/ghana"
import { refuseUnsold } from "../workflows/hooks/sales-channel-guard"
import { forShop } from "../lib/shop-view"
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
  if (verdict.allowed) return next()
  res.status(403).json({ type: "not_allowed", message: verdict.reason })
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

// Medusa 2.24.0 lets one customer ask for another's order and shows it to them (CVE-2026-154363, fixed
// in 2.24.2). No shop moves orders between customers, so asking is closed (CM-036).
export function noOrderTransfer(_req: MedusaRequest, res: MedusaResponse) {
  res.status(400).json({ type: "not_allowed", message: "Orders are not moved between customers." })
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

export default defineMiddlewares({
  routes: [
    { matcher: "/admin*", middlewares: [bridgeGuard] },
    { matcher: "/matlao*", middlewares: [matlaoGuard] },
    { matcher: "/store/payment-collections/:id/payment-sessions", methods: ["POST"], middlewares: [sellersBeforePayment, offersStillStand, paystackShop] },
    ...["/store/products", "/store/products/:id", "/store/product-variants", "/store/product-variants/:id"].map((matcher) => ({ matcher, methods: ["GET" as const], middlewares: [ownShopView] })),
    { matcher: "/store/orders/:id/transfer/request", middlewares: [noOrderTransfer] },
    // A MoMo screenshot is up to 3 MB, sent as base64 (CM-033).
    { matcher: "/store/momo/:order_id/proof", methods: ["POST"], bodyParser: { sizeLimit: "5mb" } },
  ],
  errorHandler: alertingErrorHandler,
})
