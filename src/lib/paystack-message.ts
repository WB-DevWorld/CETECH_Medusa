import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Whether Paystack itself sent this message: `x-paystack-signature` is the HMAC-SHA512, in hex, of the
 * body exactly as it arrived, made with our secret key.
 */
export function isFromPaystack(raw: unknown, signature: unknown, secret: string | undefined): boolean {
  if (!secret || !Buffer.isBuffer(raw) || typeof signature !== "string" || !/^[0-9a-f]{128}$/i.test(signature)) return false
  return timingSafeEqual(createHmac("sha512", secret).update(raw).digest(), Buffer.from(signature, "hex"))
}
