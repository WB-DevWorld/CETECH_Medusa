import { model } from "@medusajs/framework/utils"

// One manual MoMo payment per order (CM-033). The screenshot is kept here, private to staff,
// and is never served to the shop.
const MomoPayment = model.define("momo_payment", {
  id: model.id({ prefix: "momo" }).primaryKey(),
  order_id: model.text().unique(),
  status: model.enum(["awaiting_payment", "submitted", "confirmed", "rejected", "expired"]).default("awaiting_payment"),
  expires_at: model.dateTime(),
  extended: model.boolean().default(false),
  transaction_id: model.text().nullable(),
  proof: model.text().nullable(),
  proof_type: model.text().nullable(),
  submitted_at: model.dateTime().nullable(),
  decided_at: model.dateTime().nullable(),
  decided_by: model.text().nullable(),
  reason: model.text().nullable(),
})

export default MomoPayment
