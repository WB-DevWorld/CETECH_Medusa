import { test } from "node:test"
import assert from "node:assert/strict"
import { createHmac, generateKeyPairSync, sign, type KeyObject } from "node:crypto"
import { launchCheck, signInProblems } from "../src/lib/launch-checks.ts"
import { parseShopKeys, readNote } from "../src/lib/shop-sign-in.ts"

const pair = () => generateKeyPairSync("ec", { namedCurve: "P-256" })
const cetech = pair(), other = pair()
const jwk = (key: KeyObject) => key.export({ format: "jwk" })
const SETTING = JSON.stringify({ cetech: jwk(cetech.publicKey), other: jwk(other.publicKey) })
const keys = parseShopKeys(SETTING)

const NOW = Date.UTC(2026, 11, 24, 12)
const at = NOW / 1000
const PERSON = "0b9d6d3e-6f0a-4c55-9a53-0d6a4f1f2a11"
const part = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url")
function note(body: object = {}, head: object = {}, key = cetech.privateKey) {
  const text = `${part({ alg: "ES256", kid: "cetech", typ: "JWT", ...head })}.${part({ iss: "cetech", aud: "medusa-customer", sub: PERSON, iat: at, exp: at + 60, ...body })}`
  return `${text}.${sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`
}

test("a shop's fresh note names the person", () => {
  assert.deepEqual(readNote(note(), keys, NOW), { shop: "cetech", person: PERSON })
  assert.deepEqual(readNote(note({ iat: at + 4, exp: at + 60 }), keys, NOW), { shop: "cetech", person: PERSON }, "a clock 4 seconds ahead")
})

test("a note signed by anyone else is refused", () => {
  assert.equal(readNote(note({}, {}, other.privateKey), keys, NOW), null, "another shop's key")
  assert.equal(readNote(note({}, { kid: "other" }), keys, NOW), null, "names another shop")
  assert.equal(readNote(note({ iss: "other" }), keys, NOW), null, "speaks for another shop")
  assert.equal(readNote(note({}, { kid: "nobody" }), keys, NOW), null, "an unknown shop")
  assert.equal(readNote(note({}, { kid: "__proto__" }), keys, NOW), null)
  assert.equal(readNote(note(), new Map(), NOW), null, "no keys")
})

test("a changed or unsigned note is refused", () => {
  const [head, , signature] = note().split(".")
  const somebody = part({ iss: "cetech", aud: "medusa-customer", sub: "ffffffff-6f0a-4c55-9a53-0d6a4f1f2a11", iat: at, exp: at + 60 })
  assert.equal(readNote(`${head}.${somebody}.${signature}`, keys, NOW), null)
  assert.equal(readNote(`${head}.${somebody}.`, keys, NOW), null)
  const none = `${part({ alg: "none", kid: "cetech" })}.${somebody}`
  assert.equal(readNote(`${none}.`, keys, NOW), null)
  // The public key must never work as a shared secret.
  const hs = `${part({ alg: "HS256", kid: "cetech" })}.${somebody}`
  const pem = cetech.publicKey.export({ type: "spki", format: "pem" })
  assert.equal(readNote(`${hs}.${createHmac("sha256", pem).update(hs).digest("base64url")}`, keys, NOW), null)
})

test("a note that is old, early, long-lived or for something else is refused", () => {
  assert.equal(readNote(note(), keys, NOW + 60_000), null, "a minute later")
  assert.equal(readNote(note({ iat: at + 30, exp: at + 90 }), keys, NOW), null, "from the future")
  assert.equal(readNote(note({ exp: at + 3600 }), keys, NOW), null, "good for an hour")
  assert.equal(readNote(note({ exp: undefined }), keys, NOW), null, "no end")
  assert.equal(readNote(note({ iat: undefined }), keys, NOW), null, "no start")
  assert.equal(readNote(note({ aud: "something-else" }), keys, NOW), null)
  assert.equal(readNote(note({ sub: "person@example.test" }), keys, NOW), null, "an email is not an identity")
  assert.equal(readNote(note({ sub: [PERSON] }), keys, NOW), null)
})

test("anything that is not a note is refused without an error", () => {
  for (const bad of [undefined, null, 1, {}, [], "", "a.b", "a.b.c", "....", "x".repeat(5000), `${part(null)}.${part(null)}.x`]) assert.equal(readNote(bad, keys, NOW), null)
})

test("the server refuses to start with wrong sign-in keys, and never repeats one", () => {
  assert.deepEqual(signInProblems({}), [])
  assert.deepEqual(signInProblems({ SHOP_SIGN_IN_KEYS: " " }), [])
  assert.deepEqual(signInProblems({ SHOP_SIGN_IN_KEYS: SETTING }), [])
  assert.deepEqual(signInProblems({ SHOP_SIGN_IN_KEYS: JSON.stringify({ cetech: { ...jwk(cetech.publicKey), channels: ["sc_01A", "sc_01B"] } }) }), [])
  const good = jwk(cetech.publicKey)
  const wrong = {
    "one line of JSON": ["{oops", "[]", "{}", "null", '"x"'],
    "not a public P-256 key": [{ cetech: null }, { cetech: { ...good, crv: "P-384" } }, { cetech: { ...good, y: good.x } }, { cetech: { kty: "oct", k: "abc" } }].map((k) => JSON.stringify(k)),
    "list of its sales channels' ids": [[], ["Matlao shop"], "sc_1", [null]].map((channels) => JSON.stringify({ cetech: { ...good, channels } })),
    "small letters": [JSON.stringify({ "CETECH shop": good })],
  }
  for (const [says, values] of Object.entries(wrong)) for (const value of values) {
    const problems = signInProblems({ SHOP_SIGN_IN_KEYS: value })
    assert.equal(problems.length, 1, value)
    assert.match(problems[0], new RegExp(says))
  }
  const secret = jwk(cetech.privateKey)
  const [problem] = launchCheck({ SHOP_SIGN_IN_KEYS: JSON.stringify({ cetech: secret }) }).problems
  assert.match(problem, /PRIVATE key of cetech/)
  assert.ok(!problem.includes(secret.d!))
})
