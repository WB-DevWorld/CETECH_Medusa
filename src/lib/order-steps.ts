// Where an order stands and what staff do next (CM-059), for the order's page and the To do page in Medusa
// Admin. The way of working is the ERPNext team's opening-day page: ERPNext first, and nobody presses
// Fulfill items here. Pure, no Medusa imports, so the tests run it directly.

export type OrderState = {
  status: string
  /** All of the order's money is in. */
  paid: boolean
  refunded: boolean
  /** What the shop still holds of the customer's money. */
  held: number
  currency: string
  pickup: boolean
  momo: { id: string; status: string; expires_at: string } | null
  /** Fulfilments that were not cancelled. */
  parcels: { shipped: boolean; delivered: boolean }[]
  /** Every item is in one of them. */
  all_packed: boolean
}
export type Step = { name: string; state: "done" | "now" | "later" }
export type NextStep = {
  key: "check_momo" | "wait_for_payment" | "pack" | "hand_over" | "send" | "deliver" | "done" | "stopped"
  title: string; what: string
  /** `you`: whoever reads it in Medusa Admin; otherwise who has it now. */
  who: "you" | "erpnext" | "shopper" | "nobody"
  /** Where in Medusa Admin the thing is done, when that is another page. */
  link: { to: string; label: string } | null
  steps: Step[]
}

const trail = (names: string[], now: number): Step[] => names.map((name, i) => ({ name, state: i < now ? "done" : i === now ? "now" : "later" }))

export function nextStep(o: OrderState): NextStep {
  const names = o.pickup ? ["Paid", "Packed", "Picked up"] : ["Paid", "Packed", "Sent", "Delivered"]
  const say = (key: NextStep["key"], who: NextStep["who"], title: string, what: string, at: number, link: NextStep["link"] = null): NextStep => ({ key, who, title, what, link, steps: trail(names, at) })

  if (o.status === "canceled" && o.held > 0.005) return { ...say("stopped", "you", "Cancelled, but the customer's money is not paid back", `Medusa knows of no refund for ${o.currency.toUpperCase()} ${o.held.toFixed(2)}, and can't make one on a cancelled order. Look for it in the Paystack dashboard. If it is not there, make the refund there.`, 0), steps: [] }
  if (o.status === "canceled") return { ...say("stopped", "nobody", "This order is cancelled", "Nothing is sent. Its stock is back on sale.", 0), steps: [] }
  if (!o.paid) {
    if (o.momo?.status === "submitted") return say("check_momo", "you", "Check the Mobile Money payment", "The customer has sent a transaction ID. Send nothing before the payment is confirmed.", 0, { to: `/momo?payment=${o.momo.id}`, label: "Check this payment" })
    if (o.momo?.status === "awaiting_payment") return say("wait_for_payment", "shopper", "Wait for the customer to pay", "They are sending Mobile Money. Without a transaction ID in time, the order cancels itself. Send nothing yet.", 0)
    return say("wait_for_payment", "shopper", "Wait: this order is not paid", "Send nothing before the payment has arrived.", 0)
  }
  const delivered = o.parcels.length > 0 && o.parcels.every((p) => p.delivered)
  if (o.all_packed && delivered) return say("done", "nobody", o.pickup ? "Finished: the customer has it" : "Finished: delivered", o.refunded ? "Money was paid back on this order. See Payments." : "Nothing more to do.", names.length)
  // Money paid back before the goods left: sending them needs a person's decision.
  if (o.refunded && !o.all_packed) return say("stopped", "you", "Stop: money was paid back", "Ask the person who paid it back before anything else is sent. If nothing will be sent, cancel the order: that also pays back the rest and puts the stock back on sale.", 1)
  if (!o.all_packed) return say("pack", "erpnext", o.parcels.length ? "Pack the rest in ERPNext" : "Pack it in ERPNext", `In ERPNext: submit the Sales Order, pack, then submit the Delivery Note${o.pickup ? " when the goods are set aside for the customer" : " when the goods leave"}. ERPNext then tells Medusa. Don't press Fulfill items here, or the goods are counted twice.`, 1)
  if (o.pickup) return say("hand_over", "you", "Ready to collect", "Tell the customer. When they have taken it, press Mark as picked up below, unless ERPNext has done it.", 2)
  if (o.parcels.some((p) => !p.shipped && !p.delivered)) return say("send", "you", "Mark it as sent", "When the goods have left, press Mark as shipped below, unless ERPNext has done it.", 2)
  return say("deliver", "you", "Mark it as delivered", "When the customer has it, press Mark as delivered below, unless ERPNext has done it.", 3)
}
