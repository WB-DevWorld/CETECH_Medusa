import { test } from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { orderNumber, samePhone, triesNow, wholePhone } from "../src/lib/order-lookup.ts"
import { parseShopKeys, readLookupNote, readNote } from "../src/lib/shop-sign-in.ts"

test("a phone number is the same in each of its spellings", () => {
  for (const typed of ["024 000 0000", "+233 24 000 0000", "233240000000", "00233-24-000-0000", "+233 (0)24 000 0000", "0240000000"]) {
    assert.equal(wholePhone(typed), "233240000000", typed)
  }
  assert.ok(samePhone("+44 20 7946 0000", "0044 (20) 7946-0000"), "a number from another country")
})

test("the whole number counts, not its last digits", () => {
  assert.ok(!samePhone("0240000000", "0240000001"))
  assert.ok(!samePhone("+234240000000", "+233240000000"), "another country")
  assert.ok(!samePhone("240000000", "0240000000"), "a part of it")
  for (const nothing of ["", "0000", "phone", null, undefined, 240000000]) assert.ok(!samePhone(nothing, nothing), String(nothing))
})

test("an order number is a whole number above zero", () => {
  assert.equal(orderNumber(12), 12)
  assert.equal(orderNumber("12"), 12)
  for (const wrong of [0, -1, 1.5, "12a", "", null, { $gt: 0 }, [12], 2 ** 31, "9999999999"]) assert.equal(orderNumber(wrong), null, String(wrong))
})

test("wrong tries are kept for an hour from the first", () => {
  const now = 1_000_000
  assert.deepEqual(triesNow(null, now), { wrong: 0, until: now + 3600_000 })
  assert.deepEqual(triesNow({ wrong: 5, until: now + 1 }, now), { wrong: 5, until: now + 1 })
  assert.equal(triesNow({ wrong: 5, until: now }, now).wrong, 0)
})

test("a note for finding an order and a note for signing in are not the same", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" })
  const keys = parseShopKeys(JSON.stringify({ cetech: publicKey.export({ format: "jwk" }) }))
  const now = Date.UTC(2026, 11, 24, 12)
  const part = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url")
  const note = (more: object) => {
    const text = `${part({ alg: "ES256", kid: "cetech" })}.${part({ iss: "cetech", iat: now / 1000, exp: now / 1000 + 60, ...more })}`
    return `${text}.${sign("sha256", Buffer.from(text), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`
  }
  const find = note({ aud: "medusa-order-lookup" })
  const signIn = note({ aud: "medusa-customer", sub: "0b9d6d3e-6f0a-4c55-9a53-0d6a4f1f2a11" })
  assert.equal(readLookupNote(find, keys, now), "cetech")
  assert.equal(readLookupNote(find, keys, now + 60_000), null, "a minute later")
  assert.equal(readLookupNote(signIn, keys, now), null)
  assert.equal(readNote(find, keys, now), null)
  assert.equal(readNote(note({ aud: "medusa-customer" }), keys, now), null, "a sign-in without a person")
})
