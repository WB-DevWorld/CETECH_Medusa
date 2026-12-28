import { test } from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { isFromPaystack } from "../src/lib/paystack-message.ts"

const SECRET = "sk_test_x"
const body = Buffer.from('{"event":"charge.success","data":{"reference":"r1"}}')
const signed = (raw: Buffer, secret = SECRET) => createHmac("sha512", secret).update(raw).digest("hex")

test("a message with Paystack's own signature is taken", () => {
  assert.equal(isFromPaystack(body, signed(body), SECRET), true)
  assert.equal(isFromPaystack(body, signed(body).toUpperCase(), SECRET), true)
})

test("anything else is not", () => {
  assert.equal(isFromPaystack(Buffer.from('{"event":"charge.success","data":{"reference":"r2"}}'), signed(body), SECRET), false)
  assert.equal(isFromPaystack(body, signed(body, "sk_test_other"), SECRET), false)
  for (const no of [undefined, "", "abc", signed(body).slice(1), `${signed(body)}00`, [signed(body)], "z".repeat(128)]) assert.equal(isFromPaystack(body, no, SECRET), false)
  assert.equal(isFromPaystack(undefined, signed(body), SECRET), false)
  assert.equal(isFromPaystack(body.toString(), signed(body), SECRET), false)
})

test("without our key nothing can be checked, so nothing is taken", () => {
  for (const none of [undefined, ""]) assert.equal(isFromPaystack(body, createHmac("sha512", "").update(body).digest("hex"), none), false)
})
