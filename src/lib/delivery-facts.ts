// The delivery rules a shop's page needs as values, not only as words: where a choice goes, until
// what time, and when it is free (CETECH shop's matrix, rows 61, 62 and 65). They say the same as
// the texts in ../scripts/ghana.ts; test/delivery-facts.test.ts holds the two together.
//
// How many days a parcel takes outside Greater Accra is not here: the owner has not settled it.
//
// This file needs no Medusa, so the tests can run it directly.

export type DeliveryFacts = {
  /** The `province` of the address this choice is meant for: inside it, or everywhere else. Null: no address needed. */
  area: { province: string; inside: boolean } | null
  /** What is promised. Null: nothing is. */
  arrives: "same_day" | "next_working_day" | null
  /** Orders after this time (24-hour clock, in `timezone`) go a working day later. */
  order_by: string | null
  /** What must have happened by `order_by`. For manual Mobile Money, paid is when staff confirm it. */
  counted_from: "payment" | null
  /** An order that is free of charge must be paid before this time to keep `arrives`. */
  free_before: string | null
  /** True when somebody else asks the customer for a fare on top of the price here. */
  fare_later: boolean
  /** Days of the week without delivery or pickup. Null: not said. Public holidays are not here: they are `closed` (CM-048), which this file must never write. */
  closed_weekdays: string[] | null
  timezone: "Africa/Accra"
}

const ACCRA = "Greater Accra"
const plain: DeliveryFacts = { area: null, arrives: null, order_by: null, counted_from: null, free_before: null, fare_later: false, closed_weekdays: null, timezone: "Africa/Accra" }

/** By the end of the choice's `type.code`, after the seller's code: `cb-delivery-same-day`. */
export const DELIVERY_FACTS: Record<string, DeliveryFacts> = {
  "delivery-same-day": { ...plain, area: { province: ACCRA, inside: true }, arrives: "same_day", order_by: "15:00", counted_from: "payment", free_before: "13:00", closed_weekdays: ["sunday"] },
  "delivery-next-day": { ...plain, area: { province: ACCRA, inside: true }, arrives: "next_working_day", order_by: "17:00", counted_from: "payment", closed_weekdays: ["sunday"] },
  "delivery-station": { ...plain, area: { province: ACCRA, inside: false }, fare_later: true },
  // Paid to the rider (CM-040), once ../scripts/rider-delivery.ts has made it. No day or time is promised.
  "delivery-rider": { ...plain, area: { province: ACCRA, inside: true }, fare_later: true },
  pickup: { ...plain, closed_weekdays: ["sunday"] },
}

/** The facts of a choice, or undefined for one that has none, such as the old GHS 30 Delivery. */
export function factsFor(code: string | null | undefined): DeliveryFacts | undefined {
  const service = Object.keys(DELIVERY_FACTS).find((name) => code?.endsWith(`-${name}`))
  return service === undefined ? undefined : DELIVERY_FACTS[service]
}

type Stored = Record<string, unknown>

/**
 * What a choice's `cetech_delivery` becomes: our own values set (or, without `facts`, taken away) and
 * every other key kept. Our first version wrote the weekly closed day as `closed`, now the name of the
 * holiday list, so a list of plain words, or an empty one, is ours and goes. Null when nothing is left.
 */
export function withFacts(stored: unknown, facts: DeliveryFacts | null): Stored | null {
  const kept: Stored = stored && typeof stored === "object" && !Array.isArray(stored) ? { ...stored } : {}
  for (const key of Object.keys(plain)) delete kept[key]
  if (Array.isArray(kept.closed) && kept.closed.every((day) => typeof day === "string")) delete kept.closed
  const now = { ...kept, ...facts }
  return Object.keys(now).length ? now : null
}
