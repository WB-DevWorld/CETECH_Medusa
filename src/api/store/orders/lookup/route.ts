import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { orderNumber, samePhone, TRIES_FOR_KEY, TRIES_FOR_ORDER, triesNow, type Tries } from "../../../../lib/order-lookup"
import { parseShopKeys, readLookupNote } from "../../../../lib/shop-sign-in"

// POST /store/orders/lookup {note, display_id, phone}: the id of a guest's order (issue 76,
// docs/handover/SHOP-SIGN-IN.md). Only a shop's server may ask, with a signed note: whoever has an
// order's id can read the whole order. Every failure gives the same 404, and wrong tries are counted
// in Redis, so that nobody can find out which orders exist or whose phone number belongs to one.

type Body = { note?: unknown; display_id?: unknown; phone?: unknown } | undefined
type Counts = { get: (of: { key: string }) => Promise<unknown>; set: (of: { key: string; data: object; ttl: number }) => Promise<void> }

// Without Redis (local work only) the tries are counted in this process.
const here = new Map<string, unknown>()
const local: Counts = { get: async ({ key }) => here.get(key), set: async ({ key, data }) => void here.set(key, data) }

export async function POST(req: MedusaRequest<Body>, res: MedusaResponse) {
  const setting = process.env.SHOP_SIGN_IN_KEYS?.trim()
  if (!setting) return void res.status(503).json({ type: "unavailable", message: "Finding an order is not switched on." })
  const { note, display_id, phone } = req.body ?? {}
  if (!readLookupNote(note, parseShopKeys(setting))) return void res.status(401).json({ type: "unauthorized", message: "Unauthorized" })
  const number = orderNumber(display_id)
  if (!number || typeof phone !== "string") return void res.status(400).json({ type: "invalid_data", message: "display_id and phone are needed" })

  const { key, sales_channel_ids } = (req as unknown as { publishable_key_context: { key: string; sales_channel_ids: string[] } }).publishable_key_context
  const counts = (req.scope.resolve(Modules.CACHING, { allowUnregistered: true }) as Counts | undefined) ?? local
  const read = async (name: string) => triesNow((await counts.get({ key: name })) as Tries | null, Date.now())
  const addOne = (name: string, { wrong, until }: Tries) =>
    counts.set({ key: name, data: { wrong: wrong + 1, until }, ttl: Math.max(1, Math.ceil((until - Date.now()) / 1000)) })

  // One at a time for each shop, so that tries sent together are all counted.
  const answer = await req.scope.resolve(Modules.LOCKING).execute(`order-lookup:${key}`, async () => {
    const [forKey, forOrder] = [`order-lookup:${key}`, `order-lookup:${key}:${number}`]
    const [keyTries, orderTries] = [await read(forKey), await read(forOrder)]
    if (keyTries.wrong >= TRIES_FOR_KEY || orderTries.wrong >= TRIES_FOR_ORDER) return "wait" as const
    const { data: [order] } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({
      entity: "order",
      fields: ["id", "shipping_address.phone"],
      // Medusa types display_id as text; the column is a number.
      filters: { display_id: number as never, sales_channel_id: sales_channel_ids, is_draft_order: false },
    })
    if (order && samePhone(order.shipping_address?.phone, phone)) return { order_id: order.id }
    await addOne(forKey, keyTries)
    await addOne(forOrder, orderTries)
    return null
  }, { timeout: 10 })

  if (answer === "wait") return void res.status(429).json({ type: "too_many_tries", message: "Too many tries. Try again later." })
  if (!answer) return void res.status(404).json({ type: "not_found", message: "No order found with this number and phone." })
  res.json(answer)
}
