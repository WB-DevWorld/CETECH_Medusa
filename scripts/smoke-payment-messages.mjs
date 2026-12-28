// Payment messages (CM-062) on a NON-production server: one that Paystack signed is taken, every other
// one is refused before it reaches Medusa's queue. The signed one names no payment, so nothing changes.
//   MEDUSA_URL=... PAYSTACK_SECRET_KEY=sk_test_... node scripts/smoke-payment-messages.mjs
import { createHmac } from "node:crypto"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const secret = process.env.PAYSTACK_SECRET_KEY
if (!secret?.startsWith("sk_test_")) throw new Error("PAYSTACK_SECRET_KEY must be the server's test key")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production)")

const body = JSON.stringify({ event: "charge.success", data: { reference: "smoke-payment-messages", amount: 100 } })
const sign = (text, key = secret) => createHmac("sha512", key).update(text).digest("hex")
let failed = 0
async function expect(what, status, { provider = "matlao-paystack_paystack", signature, text = body } = {}) {
  const res = await fetch(`${base}/hooks/payment/${provider}`, { method: "POST", headers: { "content-type": "application/json", ...(signature ? { "x-paystack-signature": signature } : {}) }, body: text })
  const ok = res.status === status
  if (!ok) failed++
  console.log(`${ok ? "ok " : "FAILED"} ${what}: ${res.status}${ok ? "" : `, expected ${status}: ${(await res.text()).slice(0, 200)}`}`)
}

await expect("signed by Paystack", 200, { signature: sign(body) })
await expect("signed, at the address with pp_ in front", 200, { signature: sign(body), provider: "pp_matlao-paystack_paystack" })
await expect("not signed", 401)
await expect("signed with another key", 401, { signature: sign(body, "sk_test_someone_else") })
await expect("changed after signing", 401, { signature: sign(body), text: body.replace("100", "1") })
await expect("for the simulated provider", 404, { signature: sign(body), provider: "system_default" })
await expect("for a provider that isn't there", 404, { signature: sign(body), provider: "stripe_stripe" })
if (failed) { console.error(`${failed} failed`); process.exit(1) }
console.log("smoke payment messages passed")
