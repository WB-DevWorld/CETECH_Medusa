import { test } from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { claimOf, FRESH_MINUTES } from "../src/lib/order-claim.ts"
import { parseShopChannels, parseShopKeys, readClaimNote, readLookupNote, readNote, type ClaimNote } from "../src/lib/shop-sign-in.ts"

const pair = generateKeyPairSync("ec", { namedCurve: "P-256" })
const jwk = pair.publicKey.export({ format: "jwk" })
const SETTING = JSON.stringify({ cetech: { ...jwk, channels: ["sc_cetech"] }, older: jwk })
const keys = parseShopKeys(SETTING)
const NOW = Date.UTC(2026, 11, 26, 12), at = NOW / 1000
const PERSON = "0b9d6d3e-6f0a-4c55-9a53-0d6a4f1f2a11"
const part = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url")
function signed(body: object = {}) {
  const text = `${part({ alg: "ES256", kid: "cetech" })}.${part({ iss: "cetech", aud: "medusa-order-claim", sub: PERSON, order: "order_01ABC", iat: at, exp: at + 60, ...body })}`
  return `${text}.${sign("sha256", Buffer.from(text), { key: pair.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`
}

test("a note names the shop, the person, the order and perhaps a confirmed email", () => {
  assert.deepEqual(readClaimNote(signed(), keys, NOW), { shop: "cetech", person: PERSON, order: "order_01ABC", email: null })
  assert.equal(readClaimNote(signed({ email: "ama@example.test" }), keys, NOW)?.email, "ama@example.test")
})

test("a note without a whole person and order, or with an empty email, is refused", () => {
  for (const body of [{ sub: undefined }, { sub: "ama" }, { order: undefined }, { order: "" }, { order: "cart_01ABC" }, { order: ["order_01ABC"] }, { email: "" }, { email: " " }, { email: null }, { email: ["a@b.c"] }]) {
    assert.equal(readClaimNote(signed(body), keys, NOW), null, JSON.stringify(body))
  }
  assert.equal(readClaimNote(signed(), keys, NOW + 61_000), null, "a minute later")
})

test("each kind of note works for its own purpose only", () => {
  assert.equal(readNote(signed(), keys, NOW), null)
  assert.equal(readLookupNote(signed(), keys, NOW), null)
  for (const aud of ["medusa-customer", "medusa-order-lookup"]) assert.equal(readClaimNote(signed({ aud }), keys, NOW), null, aud)
})

test("a shop acts only for the channels named beside its key", () => {
  const channels = parseShopChannels(SETTING)
  assert.deepEqual(channels.get("cetech"), ["sc_cetech"])
  assert.deepEqual(channels.get("older"), [])
})

const note = (email: string | null = null): ClaimNote => ({ shop: "cetech", person: PERSON, order: "order_01ABC", email })
const order = (more: object = {}) => ({ email: "Ama@Example.test", created_at: new Date(NOW - 5 * 60_000), sales_channel_id: "sc_cetech", is_draft_order: false, customer: { id: "cus_guest", has_account: false }, ...more })
const claim = (found: any, by = note()) => claimOf(found, "cus_ama", by, ["sc_cetech"], NOW)
const old = { created_at: "2026-12-01T08:00:00Z" }

test("a guest's order is taken with the word of the same browser, for an hour", () => {
  assert.equal(claim(order()), "take")
  assert.equal(claim(order({ created_at: new Date(NOW - FRESH_MINUTES * 60_000) })), "take")
  assert.equal(claim(order({ created_at: new Date(NOW - FRESH_MINUTES * 60_000 - 1) })), "no")
})

test("later it takes a confirmed email that is the order's", () => {
  assert.equal(claim(order(old), note(" ama@example.TEST ")), "take")
  assert.equal(claim(order(old), note("kofi@example.test")), "no")
  assert.equal(claim(order(), note("kofi@example.test")), "no", "a wrong email is not made good by a fresh order")
  assert.equal(claim(order({ ...old, email: null }), note("ama@example.test")), "no")
})

test("the same customer again is told it is done, at any age", () => {
  assert.equal(claim(order({ ...old, customer: { id: "cus_ama", has_account: true } })), "done")
})

test("everything else is refused", () => {
  assert.equal(claim(undefined), "no", "no such order")
  assert.equal(claim(order({ customer: { id: "cus_kofi", has_account: true } })), "no", "another customer's")
  assert.equal(claim(order({ customer: { id: "cus_odd" } })), "no", "not known to be a guest")
  assert.equal(claim(order({ customer: null })), "no")
  assert.equal(claim(order({ is_draft_order: true })), "no")
  for (const sales_channel_id of ["sc_matlao", null]) {
    assert.equal(claim(order({ sales_channel_id })), "no", "another shop's")
    assert.equal(claim(order({ sales_channel_id, customer: { id: "cus_ama", has_account: true } })), "no", "another shop's, also when it is theirs")
  }
})
