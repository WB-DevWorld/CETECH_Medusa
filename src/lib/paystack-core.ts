import { verify, type KeyObject } from "node:crypto"

/**
 * A store of the storefront platform (CM-069). The platform writes `core` into the store's sales channel: who gets the
 * money, the platform's fee, the page a shopper returns to and the label of its payments. Everybody with an admin login
 * can change a channel, so the platform signs `core` with a key that only it has, and Medusa takes a payment only when
 * the signature is right. A channel without `core` is not one of its stores, and nothing here applies to it.
 * The keys are coreKeys() (./launch-checks.ts). This file needs no Medusa, so the tests run it directly.
 */
export type Core = {
  store: string
  kind: "single" | "marketplace"
  /** Paystack's code of the receiving account, or "main": the platform's own. */
  receiving?: string
  /** The platform's fee: hundredths of a percent, and pesewas. */
  percent?: number
  fixed?: number
  currency?: string
  returnTo?: string
  label?: string
  /** Grows with every change, so that an older `core` is known as older. */
  version: number
  signature: string
}

/** What is signed. The storefront platform builds the same text (backend/src/engine/kinds/core.ts there); both sides test one example. */
export const signedText = (channel: string, c: Omit<Core, "signature">): string =>
  JSON.stringify(["core-1", channel, c.store, c.kind, c.receiving ?? null, c.percent ?? null, c.fixed ?? null, c.currency ?? null, c.returnTo ?? null, c.label ?? null, c.version])

/** Whether the platform has written anything on this channel, right or wrong. */
export const hasCore = (metadata: unknown): boolean => {
  const core = (metadata as { core?: unknown } | null | undefined)?.core
  return core !== undefined && core !== null && core !== ""
}

const amount = (x: unknown, most: number) => x === undefined || (Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) <= most)

/** `core` of this very channel, signed by the platform; otherwise null. It may still be an older one (./store-core.ts). */
export function signedCore(channel: { id: string; metadata?: unknown }, keys: readonly KeyObject[]): Core | null {
  const core = (channel.metadata as { core?: Core } | null | undefined)?.core
  if (!core || typeof core !== "object" || typeof core.signature !== "string" || typeof core.store !== "string" || !Number.isSafeInteger(core.version) || core.version < 1) return null
  if ((core.kind !== "single" && core.kind !== "marketplace") || !amount(core.percent, 10_000) || !amount(core.fixed, Number.MAX_SAFE_INTEGER)) return null
  const text = Buffer.from(signedText(channel.id, core)), signature = Buffer.from(core.signature, "base64url")
  return keys.some((key) => verify(null, text, key, signature)) ? core : null
}
