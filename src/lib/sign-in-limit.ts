// Limits on wrong staff passwords (CM-049, SECURITY.md). Only failed attempts count, over 15 minutes:
// first for one account from one address, then for one account from anywhere, then for one address.
// An address where the account signed in during the last 30 days is held to the first limit only, so
// what strangers do elsewhere never keeps a staff member out of their usual place.
// The three servers share the counts in Redis (./sign-in-redis.ts). When Redis does not answer, each
// server counts for itself, and signing in still works.
// Customers (the "shop" provider), API keys and /store never pass through here.
//
// This file needs no Medusa, so the tests can run it directly.
import { createHash } from "node:crypto"
import { isIPv6 } from "node:net"
import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

export const WINDOW_MS = 15 * 60_000
export const KNOWN_MS = 30 * 24 * 60 * 60_000
export const SIGN_IN = { pair: 10, account: 50, address: 100 }
/** Asking for a new password. Every request counts, because Medusa's answer never says whether it failed. */
export const RESET = { pair: 5, account: 20, address: 30 }

export type Limit = { key: string; most: number }

export interface Counts {
  /** Counts one attempt under every key and answers 0, or counts nothing and answers how many ms to wait. */
  take(limits: Limit[], windowMs: number): Promise<number>
  giveBack(keys: string[]): Promise<void>
  /** Forgets one key's count, and remembers another key for a while. */
  welcome(forget: string, remember: string, ms: number): Promise<void>
  knows(key: string): Promise<boolean>
}

/** One server's own counts: for local work without Redis, and for the minutes when Redis is away. */
export class MemoryCounts implements Counts {
  private entries = new Map<string, { count: number; until: number }>()
  private now: () => number
  private most: number
  constructor(now: () => number = Date.now, most = 10_000) {
    this.now = now
    this.most = most
  }
  private live(key: string) {
    const entry = this.entries.get(key)
    if (entry && entry.until > this.now()) return entry
    this.entries.delete(key)
    return undefined
  }
  private put(key: string, count: number, ms: number) {
    if (this.entries.size >= this.most) {
      for (const old of [...this.entries.keys()]) this.live(old)
      for (const old of this.entries.keys()) {
        if (this.entries.size < this.most) break
        this.entries.delete(old)
      }
    }
    this.entries.set(key, { count, until: this.now() + ms })
  }
  async take(limits: Limit[], windowMs: number) {
    const waits = limits.map(({ key, most }) => {
      const entry = this.live(key)
      return entry && entry.count >= most ? entry.until - this.now() : 0
    })
    const wait = Math.max(0, ...waits)
    if (wait > 0) return wait
    for (const { key } of limits) {
      const entry = this.live(key)
      if (entry) entry.count++
      else this.put(key, 1, windowMs)
    }
    return 0
  }
  async giveBack(keys: string[]) {
    for (const key of keys) {
      const entry = this.live(key)
      if (entry && entry.count > 0) entry.count--
    }
  }
  async welcome(forget: string, remember: string, ms: number) {
    this.entries.delete(forget)
    this.put(remember, 1, ms)
  }
  async knows(key: string) {
    return !!this.live(key)
  }
}

/** One name for one place: IPv4 as it is, IPv6 by its first 64 bits, which is what one home or office gets. */
export function placeOf(ip: string | undefined): string {
  const plain = String(ip ?? "").trim().toLowerCase().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, "").split("%")[0]
  if (!isIPv6(plain)) return plain || "unknown"
  const [head, tail] = plain.split("::")
  const first = head ? head.split(":") : []
  const last = tail ? tail.split(":") : []
  const middle = plain.includes("::") ? Array(Math.max(0, 8 - first.length - last.length)).fill("0") : []
  return [...first, ...middle, ...last].slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":") + "::/64"
}

// Redis holds no email or address that a person could read.
const hash = (text: string) => createHash("sha256").update(text).digest("base64url").slice(0, 24)

export type Attempt = { limits: Limit[]; pair?: string; known?: string }

/** What one request is counted under. `part` is what follows /auth/:actor_type/emailpass. */
export function attemptOf(part: string, body: unknown, ip: string | undefined): Attempt {
  const kind = part.toLowerCase().replace(/^\/+|\/+$/g, "")
  const place = hash(placeOf(ip))
  const reset = kind === "reset-password"
  const { pair, account, address } = reset ? RESET : SIGN_IN
  const name = `sign-in:${reset ? "reset:" : ""}`
  const fields = (body ?? {}) as { email?: unknown; identifier?: unknown }
  // Setting the new password names nobody: the signed link in it does.
  const who = kind === "update" ? undefined : reset ? fields.identifier : fields.email
  const from = { key: `${name}address:${place}`, most: address }
  if (typeof who !== "string" || !who.trim()) return { limits: [from] }
  const person = hash(who.trim().toLowerCase())
  const both = `${name}pair:${person}:${place}`
  return {
    limits: [{ key: both, most: pair }, { key: `${name}account:${person}`, most: account }, from],
    pair: both,
    known: `sign-in:known:${person}:${place}`,
  }
}

type Taken = { wait: number; from: Counts; keys: string[] }

/** Counts an attempt before the password is looked at, so that many at the same moment cannot pass together. */
export async function takeAttempt(attempt: Attempt, stores: Counts[]): Promise<Taken> {
  for (const from of stores) {
    try {
      const known = attempt.known ? await from.knows(attempt.known) : false
      const limits = known ? attempt.limits.slice(0, 1) : attempt.limits
      return { wait: await from.take(limits, WINDOW_MS), from, keys: limits.map((l) => l.key) }
    } catch { /* this store does not answer: the next one counts */ }
  }
  return { wait: 0, from: new MemoryCounts(), keys: [] }
}

/** After the answer: a wrong password stays counted, anything else is given back. */
export async function settleAttempt(attempt: Attempt, taken: Taken, status: number, reset: boolean): Promise<void> {
  if (reset || status === 401) return
  await taken.from.giveBack(taken.keys)
  if (status === 200 && attempt.pair && attempt.known) await taken.from.welcome(attempt.pair, attempt.known, KNOWN_MS)
}

/** The guard for /auth/:actor_type/:auth_provider and what is below it. `req.ip` is what our own proxy saw. */
export function signInGuard(stores: Counts[]) {
  return async (req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) => {
    if (req.params.auth_provider !== "emailpass" || req.method === "OPTIONS") return next()
    const attempt = attemptOf(req.path, req.body, req.ip)
    const taken = await takeAttempt(attempt, stores)
    if (taken.wait > 0) {
      const seconds = Math.ceil(taken.wait / 1000)
      const minutes = Math.ceil(seconds / 60)
      res.setHeader("Retry-After", String(seconds))
      res.status(429).json({ type: "too_many_requests", message: `Too many attempts. Wait ${minutes} ${minutes === 1 ? "minute" : "minutes"}, then try again.` })
      return
    }
    const reset = /^\/+reset-password\/*$/i.test(req.path)
    // A connection closed before the answer stays counted.
    res.once("finish", () => void settleAttempt(attempt, taken, res.statusCode, reset).catch(() => {}))
    next()
  }
}
