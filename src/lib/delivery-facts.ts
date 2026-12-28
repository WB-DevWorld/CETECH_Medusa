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

/** What names a choice, beside its rules (storefront request M14). */
export type DeliveryNames = {
  short_name: { en: string; fr: string }
  /** The selling company's code, as in the product's `metadata.company`. */
  seller: string
  /** Missing when the English text says something we have no French for. */
  description_fr?: string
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

/** By the end of the choice's `type.code`, like DELIVERY_FACTS. The names are the storefront team's (M14). */
const SHORT_NAMES: Record<string, { en: string; fr: string }> = {
  "delivery-same-day": { en: "Same day in Greater Accra", fr: "Le jour même, Grand Accra" },
  "delivery-next-day": { en: "Next working day in Greater Accra", fr: "Jour ouvrable suivant, Grand Accra" },
  "delivery-station": { en: "Outside Greater Accra, by bus", fr: "Hors du Grand Accra, par bus" },
  "delivery-rider": { en: "By rider in Greater Accra", fr: "Par livreur, Grand Accra" },
  pickup: { en: "Pick up at the store", fr: "Retrait au magasin" },
}

/**
 * The French of our own texts, sentence by sentence, so that a French text can never say something else
 * than the English one on the choice: with one sentence that isn't here, there is no French text at all.
 */
const IN_FRENCH: Record<string, string> = {
  // Next day.
  "Inside Greater Accra, delivered the next working day for orders placed by 5:00 pm.": "Dans le Grand Accra, livraison le jour ouvrable suivant pour les commandes passées jusqu’à 17 h.",
  "Orders after 5:00 pm go a day later.": "Après 17 h, la commande part un jour plus tard.",
  "Inside Greater Accra, delivered the next working day for orders paid by 5:00 pm.": "Dans le Grand Accra, livraison le jour ouvrable suivant pour les commandes payées jusqu’à 17 h.",
  "Orders paid after 5:00 pm go one working day later; on a Saturday they still arrive on Monday.": "Payée après 17 h, la commande part un jour ouvrable plus tard ; le samedi, elle arrive quand même lundi.",
  "Free on orders of GHS 10,000 or more.": "Gratuit à partir de 10 000 GHS d’achats.",
  // Same day.
  "Inside Greater Accra, delivered today for orders paid before 3:00 pm; later orders go the next working day.": "Dans le Grand Accra, livraison aujourd’hui pour les commandes payées avant 15 h ; après, elles partent le jour ouvrable suivant.",
  "Inside Greater Accra, delivered today for orders paid before 3:00 pm from Monday to Saturday; later orders go the next working day, and so do orders paid on a Sunday.": "Dans le Grand Accra, livraison aujourd’hui pour les commandes payées avant 15 h, du lundi au samedi ; après, ou le dimanche, elles partent le jour ouvrable suivant.",
  "Free on orders of GHS 10,000 or more paid before 1:00 pm; a free order paid later goes the next working day.": "Gratuit à partir de 10 000 GHS d’achats payés avant 13 h ; une commande gratuite payée plus tard part le jour ouvrable suivant.",
  // Both.
  "We deliver Monday to Saturday.": "Nous livrons du lundi au samedi.",
  "No deliveries on Friday 1 January.": "Pas de livraison le vendredi 1er janvier.",
  // By bus.
  "GHS 30 takes it to the Accra station you choose (one that sends goods to your area).": "Pour 30 GHS, nous la déposons à la gare routière d’Accra de votre choix (une gare qui dessert votre région).",
  "The station calls you with its fare to you, which you pay them.": "La gare vous appelle pour vous dire son propre tarif, que vous lui payez.",
  "If you don't agree with the station, we refund you and take the goods back to our warehouse.": "Si vous n’êtes pas d’accord avec la gare, nous vous remboursons et ramenons les articles à notre entrepôt.",
  // By rider (CM-040).
  "Nothing is added to this order for delivery.": "Rien n’est ajouté à cette commande pour la livraison.",
  "We tell you the rider's price before your order leaves, and you pay the rider yourself when it arrives.": "Nous vous disons le prix du livreur avant le départ de votre commande, et vous le payez vous-même à son arrivée.",
  // Pickup.
  "Free.": "Gratuit.",
  "Come yourself or send your own rider once we confirm on WhatsApp that your order is ready, with the exact store or warehouse to collect from (usually CETECH Ghana, School Junction, Ashaley Botwe, Accra).": "Venez vous-même ou envoyez votre propre livreur une fois que nous vous avons confirmé sur WhatsApp que votre commande est prête, avec le magasin ou l’entrepôt exact où la retirer (en général CETECH Ghana, School Junction, Ashaley Botwe, Accra).",
  "Closed Sundays.": "Fermé le dimanche.",
}

/** The French for a choice's English text, or undefined when any of its sentences has none here. */
function inFrench(description: string | null | undefined): string | undefined {
  const sentences = description?.trim().split(/(?<=\.)\s+(?=[A-Z])/).map((sentence) => IN_FRENCH[sentence])
  return sentences?.length && sentences.every(Boolean) ? sentences.join(" ") : undefined
}

/** The names of a choice and, from the English text that stands on it now, its French text. */
export function namesFor(type: { code?: string | null; description?: string | null } | null | undefined): DeliveryNames | undefined {
  const service = Object.keys(SHORT_NAMES).find((name) => type?.code?.endsWith(`-${name}`))
  if (service === undefined) return undefined
  const french = inFrench(type?.description)
  return { short_name: SHORT_NAMES[service], seller: type!.code!.slice(0, -service.length - 1), ...(french ? { description_fr: french } : {}) }
}

type Stored = Record<string, unknown>
const NAMES: (keyof DeliveryNames)[] = ["short_name", "seller", "description_fr"]

/**
 * What a choice's `cetech_delivery` becomes: our own values set (or, without `facts`, taken away) and
 * every other key kept. Our first version wrote the weekly closed day as `closed`, now the name of the
 * holiday list, so a list of plain words, or an empty one, is ours and goes. Null when nothing is left.
 */
export function withFacts(stored: unknown, facts: (DeliveryFacts & Partial<DeliveryNames>) | null): Stored | null {
  const kept: Stored = stored && typeof stored === "object" && !Array.isArray(stored) ? { ...stored } : {}
  for (const key of [...Object.keys(plain), ...NAMES]) delete kept[key]
  if (Array.isArray(kept.closed) && kept.closed.every((day) => typeof day === "string")) delete kept.closed
  const now = { ...kept, ...facts }
  return Object.keys(now).length ? now : null
}
