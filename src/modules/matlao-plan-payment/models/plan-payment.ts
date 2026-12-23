import { model } from "@medusajs/framework/utils"

/** One Matlao invoice and the cart that takes its payment. The unique invoice stops a second charge. */
export const MatlaoPlanPayment = model.define("matlao_plan_payment", {
  id: model.id({ prefix: "mpp" }).primaryKey(),
  invoice_id: model.text().unique(),
  plan: model.text(),
  interval: model.text(),
  kind: model.text(),
  amount_minor: model.number(),
  currency: model.text(),
  cart_id: model.text().unique().nullable(),
})
