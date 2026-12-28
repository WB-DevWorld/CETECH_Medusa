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
  // The same ID once staff confirm this payment; empty otherwise. Unique, so the database lets one
  // order at a time be confirmed with an ID, also when two are confirmed at the same moment (CM-050).
  confirmed_transaction_id: model.text().unique().nullable(),
  proof: model.text().nullable(),
  proof_type: model.text().nullable(),
  submitted_at: model.dateTime().nullable(),
  decided_at: model.dateTime().nullable(),
  decided_by: model.text().nullable(),
  reason: model.text().nullable(),
}).indexes([{ on: ["status"] }, { on: ["transaction_id"] }])

export default MomoPayment
