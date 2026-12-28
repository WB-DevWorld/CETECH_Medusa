import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { paystackShops, totalsSecrets } from "../../../../lib/launch-checks"
import { isMatlao as holds } from "../../../../lib/matlao-plans"
import { MOMO_PROVIDER_ID } from "../../../../lib/momo"
import { shopOfChannel } from "../../../../lib/paystack-reconcile"
import { boundsOf, daysAsked, MOST_DAYS, totalsAnswer, TOTALS_SQL } from "../../../../lib/shop-totals"
import { SHOP } from "../../../../scripts/ghana"

// GET /shops/:shop/totals?from=2026-12-24&to=2026-12-25: what one shop took, day by day (CM-054), for
// that shop's own server. The secret is that shop's alone and opens nothing else; it is checked here, in
// the only place it works. A wrong secret, another shop's and a shop nobody has all get the same answer.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("cache-control", "no-store")
  const secrets = totalsSecrets()
  if (!secrets) return void res.status(503).json({ type: "unavailable", message: "Shop totals are not switched on." })
  const secret = secrets.get(req.params.shop)
  if (!secret || !holds(req.headers.authorization, secret)) return void res.status(401).json({ type: "unauthorized", message: "Unauthorized" })
  const days = daysAsked(req.query.from, req.query.to)
  if (!days) return void res.status(400).json({ type: "invalid_data", message: `from and to must be days such as 2026-12-24, in order, and at most ${MOST_DAYS} days` })

  const [store] = await req.scope.resolve(Modules.STORE).listStores()
  const all = await req.scope.resolve(Modules.SALES_CHANNEL).listSalesChannels({}, { select: ["id", "name"], take: null as never })
  const channels = all.filter((channel) => shopOfChannel(channel, store?.default_sales_channel_id, paystackShops()) === req.params.shop).map((channel) => channel.id)
  const [start, end] = boundsOf(days)
  const db = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  const { rows } = await db.raw(TOTALS_SQL, { channels, paystack: SHOP.paystackProviderId, momo: MOMO_PROVIDER_ID, start, end })
  res.json({ shop: req.params.shop, timezone: "UTC", from: days[0], to: days.at(-1), days: totalsAnswer(days, rows) })
}
