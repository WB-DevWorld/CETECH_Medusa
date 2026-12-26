import { defineMiddlewares, errorHandler } from "@medusajs/framework/http"
import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { refreshCartItemsWorkflow } from "@medusajs/medusa/core-flows"
import { bridgeMayCall, isBridgeKey, isBridgeUser } from "../lib/bridge-access"
import { plansConfig } from "../lib/launch-checks"
import { isMatlao } from "../lib/matlao-plans"
import { MOMO_PROVIDER_ID } from "../lib/momo"
import { paidByMomo, orderFacts, refuseMomo, turnUntilAnswered } from "../lib/momo-store"
import { shopOfChannel } from "../lib/paystack-reconcile"
import { SHOP } from "../scripts/ghana"
import { inTime } from "../lib/delivery-holidays"
import { choicesNow } from "../lib/delivery-promise"
import { promisingOptions } from "../lib/delivery-holidays-store"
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

/**
 * Medusa's own "Capture payment" and "Cancel order" take the same turn as staff's decision on a MoMo
 * payment (CM-056), so that Medusa's own checks see how that decision ended.
 */
export async function momoCaptureTurn(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [found] } = await query.graph({ entity: "payment", fields: ["id", "provider_id", "payment_collection.order.id"], filters: { id: req.params.id } })
    const payment = found as { provider_id?: string; payment_collection?: { order?: { id: string } | null } | null } | undefined
    const orderId = payment?.provider_id === MOMO_PROVIDER_ID ? payment.payment_collection?.order?.id : undefined
    if (!orderId) return next()
    await turnUntilAnswered(req.scope, orderId, res, next)
  } catch (error) {
    if (!res.headersSent) next(error)
  }
}

export async function momoCancelTurn(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  try {
    const order = await orderFacts(req.scope, req.params.id)
    if (!order || !paidByMomo(order)) return next()
    await turnUntilAnswered(req.scope, order.id, res, next)
  } catch (error) {
    if (!res.headersSent) next(error)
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
    inTime(promisingOptions(req.scope, options.map((o: any) => o.id)))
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
    { matcher: "/admin/payments/:id/capture", methods: ["POST"], middlewares: [momoCaptureTurn] },
    { matcher: "/admin/orders/:id/cancel", methods: ["POST"], middlewares: [momoCancelTurn] },
    { matcher: "/matlao*", middlewares: [matlaoGuard] },
    { matcher: "/store/payment-collections/:id/payment-sessions", methods: ["POST"], middlewares: [momoMayStart, offersStillStand, paystackShop] },
    { matcher: "/store/carts/:id/complete", methods: ["POST"], middlewares: [momoMayPlace] },
    { matcher: "/store/shipping-options", methods: ["GET"], middlewares: [choicesForNow] },
    { matcher: "/store/orders/:id/transfer/request", middlewares: [noOrderTransfer] },
    // A MoMo screenshot is up to 3 MB, sent as base64 (CM-033).
    { matcher: "/store/momo/:order_id/proof", methods: ["POST"], bodyParser: { sizeLimit: "5mb" } },
  ],
  errorHandler: alertingErrorHandler,
})
