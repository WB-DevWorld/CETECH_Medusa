// A guest finds an order again by its number and the phone number typed at checkout (issue 76).
// The rules only, without Medusa, so the tests can run them directly; the address is
// src/api/store/orders/lookup/route.ts.

const HOUR_MS = 3600_000
/** Order numbers follow one another, so the number of wrong tries is what protects a phone number. */
export const TRIES_FOR_ORDER = 5
export const TRIES_FOR_KEY = 100

/**
 * One way of writing a phone number: digits only, with Ghana's 233 in front of a local one, so that
 * 024 000 0000, +233 24 000 0000 and 233240000000 are equal. Null when it can't be a whole number.
 */
export function wholePhone(typed: unknown): string | null {
  if (typeof typed !== "string" || typed.length > 40) return null
  let digits = typed.replace(/\D/g, "").replace(/^00/, "")
  if (/^0\d{9}$/.test(digits)) digits = `233${digits.slice(1)}`
  if (/^2330\d{9}$/.test(digits)) digits = `233${digits.slice(4)}` // +233 (0)24 000 0000
  return digits.length >= 7 && digits.length <= 15 ? digits : null
}

export const samePhone = (a: unknown, b: unknown) => {
  const whole = wholePhone(a)
  return whole !== null && whole === wholePhone(b)
}

/** An order number as a shop may send it, or null. */
export function orderNumber(value: unknown): number | null {
  const number = typeof value === "string" && /^\d{1,9}$/.test(value) ? Number(value) : value
  return typeof number === "number" && Number.isInteger(number) && number > 0 && number < 2 ** 31 ? number : null
}

export type Tries = { wrong: number; until: number }

/** The wrong tries of this hour; an hour that is over starts again at none. */
export const triesNow = (tries: Tries | null | undefined, now: number): Tries =>
  tries && tries.until > now ? tries : { wrong: 0, until: now + HOUR_MS }
