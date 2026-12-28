import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { askedFor, periodOf, soldAnswer, soldSql, type Sold } from "../../../lib/sold-count"

// GET /store/sold?ids=prod_1,prod_2 : units sold in the shop of the publishable key. Without `ids`,
// its best sellers. `days` (7, 30, 90 or 365) counts only that long back. Off until SOLD_COUNTS=true, because it shows the shop's sales to everybody.

const KEEP_MS = 60 * 60 * 1000
type Kept = { sold: Promise<Sold[]>; counted_at: string; until: number }
// Counted once an hour for each shop and period, on each server, so that a busy product page costs nothing.
const kept = new Map<string, Kept>()

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  if (process.env.SOLD_COUNTS !== "true") return void res.status(503).json({ type: "unavailable", message: "Sold counts are not switched on." })
  const ids = askedFor(req.query.ids)
  if (ids === undefined) return void res.status(400).json({ type: "invalid_data", message: "ids must be 1 to 100 product ids with commas between them" })
  const days = periodOf(req.query.days)
  if (days === undefined) return void res.status(400).json({ type: "invalid_data", message: "days must be 7, 30, 90 or 365" })
  const channels = (req as unknown as { publishable_key_context: { sales_channel_ids: string[] } }).publishable_key_context.sales_channel_ids
  if (channels.length !== 1) return void res.status(400).json({ type: "invalid_data", message: "This key belongs to several shops, so there is no one count." })

  const name = `${channels[0]}:${days}`
  let now = kept.get(name)
  if (!now || now.until < Date.now()) {
    const db = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION)
    const sold = db.raw(soldSql(days), [channels[0]]).then(({ rows }: { rows: Sold[] }) => rows)
    now = { sold, counted_at: new Date().toISOString(), until: Date.now() + KEEP_MS }
    kept.set(name, now)
    // A failed count is not kept: the next question counts again.
    sold.catch(() => kept.delete(name))
  }
  res.json({ sold: soldAnswer(await now.sold, ids), days, counted_at: now.counted_at })
}
