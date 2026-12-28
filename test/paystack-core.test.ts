import { test } from "node:test"
import assert from "node:assert/strict"
import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto"
import { coreKeys, coreProblems, launchCheck } from "../src/lib/launch-checks.ts"
import { hasCore, signedCore, signedText, type Core } from "../src/lib/paystack-core.ts"

// The key pair is the first example of RFC 8032, known to everybody. The storefront platform tests the same example (backend/tests/core.test.ts there), so that both sides build the same text.
const PAIR = { kty: "OKP", crv: "Ed25519", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo", d: "nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A" }
const { d: _private, ...PUBLIC } = PAIR
const env = { CORE_PUBLIC_KEYS: JSON.stringify([PUBLIC]) }
const keys = coreKeys(env)
const words: Omit<Core, "signature"> = { store: "str_1", kind: "single", receiving: "ACCT_one", percent: 250, fixed: 50, currency: "GHS", returnTo: "https://shop.example/payment/return", label: "ama-shop", version: 1_798_000_000_000_000 }
const signed = (channel: string, c: Omit<Core, "signature">): Core => ({ ...c, signature: sign(null, Buffer.from(signedText(channel, c)), createPrivateKey({ key: PAIR, format: "jwk" })).toString("base64url") })
const core = signed("sc_1", words)

test("the text that is signed, and its signature, are those of the storefront platform", () => {
  assert.equal(signedText("sc_1", words), '["core-1","sc_1","str_1","single","ACCT_one",250,50,"GHS","https://shop.example/payment/return","ama-shop",1798000000000000]')
  assert.equal(core.signature, "BhkqJBqoqmlBp6gn-G29eVA-jkt0Ln89vMO4iOM1_KeS_PlK1KOHglQ1kxPQ7QWSjrLH-wlHhSncDVYTFXeLDw")
  assert.equal(signedText("sc_1", { store: "str_1", kind: "marketplace", version: 1 }), '["core-1","sc_1","str_1","marketplace",null,null,null,null,null,null,1]')
})

test("only what the platform signed for this very channel counts", () => {
  assert.deepEqual(signedCore({ id: "sc_1", metadata: { core } }, keys), core)
  assert.equal(signedCore({ id: "sc_2", metadata: { core } }, keys), null, "copied from another channel")
  for (const [part, other] of Object.entries({ store: "str_2", kind: "marketplace", receiving: "ACCT_two", percent: 0, fixed: 0, currency: "USD", returnTo: "https://other.example/", label: "other", version: words.version + 1 })) {
    assert.equal(signedCore({ id: "sc_1", metadata: { core: { ...core, [part]: other } } }, keys), null, `${part} changed by hand`)
    const { [part as "store"]: _gone, ...less } = core
    assert.equal(signedCore({ id: "sc_1", metadata: { core: less } }, keys), null, `${part} taken out`)
  }
  assert.equal(signedCore({ id: "sc_1", metadata: { core: words } }, keys), null, "not signed")
  assert.equal(signedCore({ id: "sc_1", metadata: { core } }, []), null, "no key here")
  assert.equal(signedCore({ id: "sc_1", metadata: { core } }, coreKeys({ CORE_PUBLIC_KEYS: JSON.stringify([generateKeyPairSync("ed25519").publicKey.export({ format: "jwk" })]) })), null, "another key")
  for (const wrong of [{ percent: -1 }, { percent: 10_001 }, { fixed: 0.5 }, { version: 0 }]) assert.equal(signedCore({ id: "sc_1", metadata: { core: signed("sc_1", { ...words, ...wrong }) } }, keys), null, JSON.stringify(wrong))
})

test("while the key is being changed, both keys count", () => {
  const next = generateKeyPairSync("ed25519").publicKey.export({ format: "jwk" })
  assert.ok(signedCore({ id: "sc_1", metadata: { core } }, coreKeys({ CORE_PUBLIC_KEYS: JSON.stringify([next, PUBLIC]) })))
})

test("a channel without `core` is no store of the platform; anything else there is one, right or wrong", () => {
  for (const none of [null, undefined, {}, { core: "" }, { core: null }]) assert.equal(hasCore(none), false)
  for (const some of [{ core }, { core: {} }, { core: "x" }, { core: 0 }]) assert.equal(hasCore(some), true)
})

test("wrong settings stop the start, and no key is repeated", () => {
  assert.deepEqual(coreProblems({}), [])
  assert.deepEqual(coreProblems({ ...env, CORE_URL: "https://core.example", CORE_QUOTE_KEY: "q".repeat(32) }), [])
  const secret = coreProblems({ CORE_PUBLIC_KEYS: JSON.stringify([PAIR]) })
  assert.match(secret[0], /PRIVATE/); assert.ok(!secret[0].includes(PAIR.d))
  assert.deepEqual(coreKeys({ CORE_PUBLIC_KEYS: JSON.stringify([PUBLIC, PAIR]) }), [], "one wrong key, and none counts")
  for (const text of ["{oops", "[]", "{}", '[{"kty":"EC"}]', "[null]"]) assert.equal(coreProblems({ CORE_PUBLIC_KEYS: text }).length, 1, text)
  for (const half of [{ CORE_URL: "https://core.example" }, { CORE_QUOTE_KEY: "q".repeat(32) }, { CORE_URL: "core", CORE_QUOTE_KEY: "q".repeat(32) }, { CORE_URL: "https://core.example", CORE_QUOTE_KEY: "short" }]) assert.equal(coreProblems(half).length, 1)
  assert.ok(launchCheck({ CORE_PUBLIC_KEYS: "[]" }).problems.some((p) => p.includes("CORE_PUBLIC_KEYS")))
  assert.ok(launchCheck({ MEDUSA_ENV: "production", CORE_URL: "http://core.example", CORE_QUOTE_KEY: "q".repeat(32) }).problems.some((p) => p.startsWith("CORE_URL must use https")))
})
