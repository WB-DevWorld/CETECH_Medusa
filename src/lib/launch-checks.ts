// Settings checks run when Medusa starts (medusa-config.ts), so a wrong setting stops the
// server at boot instead of taking money the wrong way. See
// docs/handover/PRODUCTION-LAUNCH-RUNBOOK.md, "What the server refuses".
//
// - Everywhere: PAYSTACK_SECRET_KEY, when set, must be a Paystack secret key, and a LIVE key is
//   refused unless MEDUSA_ENV=production. A live key can never end up on staging or a laptop.
// - With MEDUSA_ENV=production (set by ops/compose.production.yml, never by staging):
//   a Paystack key is required and must be live (a test key only with PAYSTACK_ALLOW_TEST_KEY=true,
//   for the launch rehearsal); every address is https, not localhost and not a staging address;
//   the simulated payment provider and sample products are refused; secrets are long and differ.
// - Everywhere: once MATLAO_PLANS_SECRET is set, the other plan payment settings must be right too.
// - Everywhere: SHOP_SIGN_IN_KEYS, when set, holds only public keys; a private one is refused.
//
// This file needs no Medusa, so the tests can run it directly.

import { createPublicKey, type JsonWebKey } from "node:crypto"

export type Env = Record<string, string | undefined>
export type LaunchCheck = { production: boolean; problems: string[]; warnings: string[] }

const URL_SETTINGS = ["MEDUSA_BACKEND_URL", "STORE_CORS", "ADMIN_CORS", "AUTH_CORS", "PAYSTACK_CALLBACK_URL"] as const

function urlProblem(name: string, value: string): string | undefined {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return `${name} has "${value}", which is not a full address (https://...)`
  }
  if (url.protocol !== "https:") return `${name} must use https on production (has ${url.protocol}//${url.host})`
  const host = url.hostname.toLowerCase()
  if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".test") || host.endsWith(".local")) {
    return `${name} points at ${host}, which is not a public address`
  }
  if (host.includes("staging")) return `${name} points at a staging address (${host}); production must not use staging's settings`
  return undefined
}

export function launchCheck(env: Env): LaunchCheck {
  const production = env.MEDUSA_ENV === "production"
  const problems: string[] = []
  const warnings: string[] = []
  const key = (env.PAYSTACK_SECRET_KEY ?? "").trim()
  const live = key.startsWith("sk_live_")
  const test = key.startsWith("sk_test_")

  if (env.MEDUSA_ENV && env.MEDUSA_ENV !== "production" && env.MEDUSA_ENV !== "staging") {
    problems.push(`MEDUSA_ENV is "${env.MEDUSA_ENV}"; use production, staging, or leave it empty`)
  }
  if (key && !live && !test) problems.push("PAYSTACK_SECRET_KEY is not a Paystack secret key (it should start sk_live_ or sk_test_; a pk_ key is the public one)")
  if (live && !production) problems.push("PAYSTACK_SECRET_KEY is a LIVE key, but this is not production (MEDUSA_ENV is not production). Use the test key here")

  problems.push(...plansProblems(env, production))
  problems.push(...signInProblems(env))

  if (!production) return { production, problems, warnings }

  if (!key) problems.push("PAYSTACK_SECRET_KEY must be set on production: without it nobody can pay")
  if (test) {
    if (env.PAYSTACK_ALLOW_TEST_KEY === "true") warnings.push("Paystack is in TEST mode on production (PAYSTACK_ALLOW_TEST_KEY=true): no real money moves. Type the live key and remove PAYSTACK_ALLOW_TEST_KEY before launch")
    else problems.push("PAYSTACK_SECRET_KEY is a test key on production. Type the live key, or set PAYSTACK_ALLOW_TEST_KEY=true for the launch rehearsal only")
  }
  if (live && env.PAYSTACK_ALLOW_TEST_KEY === "true") warnings.push("PAYSTACK_ALLOW_TEST_KEY=true is still set; remove it (the key is live, so it does nothing)")

  for (const name of URL_SETTINGS) {
    const raw = (env[name] ?? "").trim()
    if (!raw) {
      problems.push(`${name} must be set on production`)
      continue
    }
    const values = name.endsWith("_CORS") ? raw.split(",").map((v) => v.trim()).filter(Boolean) : [raw]
    for (const value of values) {
      const problem = urlProblem(name, value)
      if (problem) problems.push(problem)
    }
  }

  // CETECH's own shop (CM-035): empty means its Paystack payments are refused, so only a wrong address is a problem.
  const cetechReturn = env.PAYSTACK_CETECH_CALLBACK_URL?.trim()
  const cetechProblem = cetechReturn ? urlProblem("PAYSTACK_CETECH_CALLBACK_URL", cetechReturn) : undefined
  if (cetechProblem) problems.push(cetechProblem)

  for (const name of ["JWT_SECRET", "COOKIE_SECRET"] as const) {
    if ((env[name] ?? "").length < 32) problems.push(`${name} must be at least 32 characters on production (openssl rand -hex 32)`)
  }
  if (env.JWT_SECRET && env.JWT_SECRET === env.COOKIE_SECRET) problems.push("JWT_SECRET and COOKIE_SECRET must be different")
  if (!env.DATABASE_URL) problems.push("DATABASE_URL must be set on production")
  if (!env.REDIS_URL) problems.push("REDIS_URL must be set on production (events, workflows and locks must survive a restart)")
  if (env.MEDUSA_ALLOW_MANUAL_PAYMENT === "true") problems.push("MEDUSA_ALLOW_MANUAL_PAYMENT=true is refused on production: it would let orders through unpaid")
  if (env.MEDUSA_ALLOW_SAMPLES === "true") problems.push("MEDUSA_ALLOW_SAMPLES=true is refused on production: products come only from the Commerce Bridge")
  if (env.BRIDGE_WEBHOOK_URL && !env.BRIDGE_WEBHOOK_URL.startsWith("https://")) problems.push("BRIDGE_WEBHOOK_URL must be https on production")
  const shopWebhook = env.CETECH_ORDER_WEBHOOK_URL?.trim()
  const shopWebhookProblem = shopWebhook ? urlProblem("CETECH_ORDER_WEBHOOK_URL", shopWebhook) : undefined
  if (shopWebhookProblem) problems.push(shopWebhookProblem)
  if (!env.ALERT_WEBHOOK_URL) warnings.push("ALERT_WEBHOOK_URL is empty: server errors are only in the log, nobody is told")

  return { production, problems, warnings }
}

/** Throws with every problem at once, so one boot shows all that needs fixing. */
export function assertLaunchSettings(env: Env, log: (line: string) => void = (l) => console.warn(l)): void {
  const { problems, warnings } = launchCheck(env)
  for (const w of warnings) log(`[launch-checks] warning: ${w}`)
  if (problems.length) {
    throw new Error(`Medusa will not start with these settings:\n- ${problems.join("\n- ")}`)
  }
}

// Matlao's plan payments (CM-032, ./matlao-plans.ts): on only when every setting is right.
const MIN_PLANS_SECRET = 32
export type PlansConfig = { secret: string; returnUrl: string; webhookUrl: string }

const LOCAL = ["localhost", "127.0.0.1"]

function addressProblem(name: string, value: string, production: boolean): string | null {
  let url: URL
  try { url = new URL(value) } catch { return `${name} must be a full address (https://...)` }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL.includes(url.hostname) && !production)) return `${name} must use https`
  if (production && LOCAL.includes(url.hostname)) return `${name} points at ${url.hostname}, which is not a public address`
  if (production && url.hostname.includes("staging")) return `${name} points at a staging address (${url.hostname})`
  return null
}

/** What is wrong with the plan settings; empty when they are right, or when the feature is off. */
export function plansProblems(env: Env, production = env.MEDUSA_ENV === "production"): string[] {
  const secret = env.MATLAO_PLANS_SECRET?.trim()
  if (!secret) return []
  const problems: string[] = []
  if (secret.length < MIN_PLANS_SECRET) problems.push(`MATLAO_PLANS_SECRET must be at least ${MIN_PLANS_SECRET} characters (openssl rand -hex 32)`)
  if (!env.PAYSTACK_SECRET_KEY?.trim()) problems.push("MATLAO_PLANS_SECRET is set, but PAYSTACK_SECRET_KEY is not: plan payments need Paystack")
  for (const name of ["MATLAO_PLANS_RETURN_URL", "MATLAO_PLANS_WEBHOOK_URL"] as const) {
    const value = env[name]?.trim()
    const problem = value ? addressProblem(name, value, production) : `${name} must be set when MATLAO_PLANS_SECRET is`
    if (problem) problems.push(problem)
  }
  return problems
}

/** The settings, or null when plan payments are off or a setting is wrong. */
export function plansConfig(env: Env = process.env): PlansConfig | null {
  const secret = env.MATLAO_PLANS_SECRET?.trim()
  if (!secret || plansProblems(env).length) return null
  return { secret, returnUrl: env.MATLAO_PLANS_RETURN_URL!.trim(), webhookUrl: env.MATLAO_PLANS_WEBHOOK_URL!.trim() }
}

/** What is wrong with the shops' sign-in keys (CM-036, ./shop-sign-in.ts); empty when right, or when off. Never repeats a key. */
export function signInProblems(env: Env): string[] {
  const text = env.SHOP_SIGN_IN_KEYS?.trim()
  if (!text) return []
  let keys: unknown
  try { keys = JSON.parse(text) } catch { keys = null }
  if (!keys || typeof keys !== "object" || Array.isArray(keys) || !Object.keys(keys).length) {
    return ['SHOP_SIGN_IN_KEYS must be one line of JSON: {"<shop id>":{"kty":"EC","crv":"P-256","x":"...","y":"..."}}']
  }
  return Object.entries(keys as Record<string, JsonWebKey | null>).flatMap(([shop, key]) => {
    if (!/^[a-z0-9-]+$/.test(shop)) return ["SHOP_SIGN_IN_KEYS has a shop id that is not small letters, digits and dashes"]
    if (key?.d) return [`SHOP_SIGN_IN_KEYS has the PRIVATE key of ${shop}. Only the public half belongs here; make a new pair, because this one has been shown`]
    try {
      if (key?.kty !== "EC" || key.crv !== "P-256") throw new Error()
      createPublicKey({ key, format: "jwk" })
      return []
    } catch {
      return [`SHOP_SIGN_IN_KEYS: the key of ${shop} is not a public P-256 key`]
    }
  })
}
