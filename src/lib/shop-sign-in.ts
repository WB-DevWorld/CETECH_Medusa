// A shop's customers who signed in with AccessLobby (CM-036, docs/handover/SHOP-SIGN-IN.md).
// The shop's server signs a short note, "this AccessLobby person is signed in with me", and Medusa
// checks it with that shop's public key. This file needs no Medusa, so the tests can run it directly.
// First written by the Complicated Storefront team (their docs/plan/MEDUSA-CUSTOMER-SIGN-IN.md).
import { createPublicKey, verify, type JsonWebKey, type KeyObject } from "node:crypto"

/** One public key for each shop's server, by shop id. The private half never leaves that server. */
export type ShopKeys = Map<string, KeyObject>

export const NOTE_AUDIENCE = "medusa-customer"
/** For a shop's server asking for a guest's order (./order-lookup.ts). Neither note works as the other. */
export const LOOKUP_AUDIENCE = "medusa-order-lookup"
const LIFE_SECONDS = 60
const CLOCK_SECONDS = 5
const MAX_LENGTH = 2000
const PERSON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Reads SHOP_SIGN_IN_KEYS, already checked at boot by signInProblems (./launch-checks.ts). */
export function parseShopKeys(text: string): ShopKeys {
  const keys = JSON.parse(text) as Record<string, JsonWebKey>
  return new Map(Object.entries(keys).map(([shop, key]) => [shop, createPublicKey({ key, format: "jwk" })]))
}

const readPart = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown> | null

/** The shop and what it wrote in a fresh signed note (a JWT, ES256), or null for anything not exactly right. */
function readSigned(note: unknown, keys: ShopKeys, audience: string, now: number): { shop: string; sub: unknown } | null {
  if (typeof note !== "string" || note.length > MAX_LENGTH) return null
  const parts = note.split(".")
  if (parts.length !== 3) return null
  try {
    const head = readPart(parts[0])
    const shop = head?.kid
    const key = typeof shop === "string" ? keys.get(shop) : undefined
    if (typeof shop !== "string" || !key || head?.alg !== "ES256") return null
    const signed = verify("sha256", Buffer.from(`${parts[0]}.${parts[1]}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(parts[2], "base64url"))
    if (!signed) return null
    const { iss, aud, sub, iat, exp } = readPart(parts[1]) ?? {}
    if (iss !== shop || aud !== audience) return null
    if (!Number.isInteger(iat) || !Number.isInteger(exp)) return null
    const [from, until, at] = [iat as number, exp as number, now / 1000]
    if (from > at + CLOCK_SECONDS || until <= at || until - from > LIFE_SECONDS) return null
    return { shop, sub }
  } catch {
    return null
  }
}

/** The shop and the person it says is signed in, or null. */
export function readNote(note: unknown, keys: ShopKeys, now = Date.now()): { shop: string; person: string } | null {
  const found = readSigned(note, keys, NOTE_AUDIENCE, now)
  return found && typeof found.sub === "string" && PERSON.test(found.sub) ? { shop: found.shop, person: found.sub } : null
}

/** The shop whose server asks for a guest's order, or null. */
export const readLookupNote = (note: unknown, keys: ShopKeys, now = Date.now()): string | null =>
  readSigned(note, keys, LOOKUP_AUDIENCE, now)?.shop ?? null
