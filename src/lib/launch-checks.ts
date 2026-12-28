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
// - Everywhere: AUTH_MFA_ENCRYPTION_KEY, when set, is long and used for nothing else; STAFF_SECOND_STEP=required needs it.
// - Everywhere: SHOP_SIGN_IN_KEYS, when set, holds only public keys; a private one is refused.
// - Everywhere: PAYSTACK_SHOPS, when set, names each further shop once, with its own label and return address.
// - Everywhere: CORE_PUBLIC_KEYS, when set, holds only public keys, and CORE_URL comes with CORE_QUOTE_KEY (CM-071).
// - Everywhere: CETECH_ORDER_WEBHOOK_TOPICS, when set, names only messages that exist.
// - Everywhere: SHOP_TOTALS_SECRETS, when set, holds a long secret of its own for each shop it names.
//
// This file needs no Medusa, so the tests can run it directly.

import { createPublicKey, type JsonWebKey, type KeyObject } from "node:crypto"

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
  problems.push(...paystackShopsProblems(env, production))
  problems.push(...coreProblems(env))
  problems.push(...shopTopicProblems(env))
  problems.push(...totalsProblems(env))
  problems.push(...secondStepProblems(env))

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
  const coreUrlProblem = env.CORE_URL?.trim() ? urlProblem("CORE_URL", env.CORE_URL.trim()) : undefined
  if (coreUrlProblem) problems.push(coreUrlProblem)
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
  if (!env.AUTH_MFA_ENCRYPTION_KEY?.trim()) warnings.push("AUTH_MFA_ENCRYPTION_KEY is empty: staff sign in with a password alone")
  else if (env.STAFF_SECOND_STEP?.trim() !== "required") warnings.push("STAFF_SECOND_STEP is not required yet: staff who have not switched on their second step sign in with a password alone")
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

/**
 * A shop that takes Paystack payments. `source` is the label each payment carries at Paystack, and
 * `name` what staff read in an alert. The two shops in the code are found by their channel's name
 * (`channel`), as always; a shop of the setting by its channel's id.
 */
export type PaystackShop = { source: string; name: string; channel?: string; channelId?: string; returnUrl?: string }

/** The shops the code knows (CM-035); their return addresses have settings of their own (medusa-config.ts). */
export const BUILT_IN_SHOPS: readonly PaystackShop[] = [
  { source: "matlao-shop", channel: "Matlao shop", name: "Matlao shop" },
  { source: "cetech-shop", channel: "CETECH Next.js shop", name: "CETECH shop" },
]
export const PLAN_SOURCE = "matlao-plan"

/**
 * Reads PAYSTACK_SHOPS (CM-051): further shops, each on its own sales channel. The channel is named by
 * its id: staff can rename a channel in Admin, and two may have one name, which must never send a
 * customer to another shop's page. A list, not an object by channel: JSON hides a key given twice.
 */
function readPaystackShops(env: Env, production: boolean): { shops: PaystackShop[]; problems: string[] } {
  const text = env.PAYSTACK_SHOPS?.trim()
  if (!text) return { shops: [], problems: [] }
  let list: unknown
  try { list = JSON.parse(text) } catch { list = null }
  if (!Array.isArray(list) || !list.length) {
    return { shops: [], problems: ['PAYSTACK_SHOPS must be one line of JSON: [{"channel":"sc_...","label":"brand-shop","return_url":"https://..."}]'] }
  }
  const shops: PaystackShop[] = []
  const problems: string[] = []
  const labels = new Set([...BUILT_IN_SHOPS.map((s) => s.source), PLAN_SOURCE])
  const channels = new Set<string>()
  list.forEach((entry: unknown, i) => {
    const where = `PAYSTACK_SHOPS, shop ${i + 1}`
    const { channel, label, return_url: returnUrl, ...rest } = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>
    const extra = Object.keys(rest)
    if (extra.length) problems.push(`${where} has ${extra.join(", ")}; it takes only channel, label and return_url`)
    if (typeof channel !== "string" || !/^sc_\w+$/.test(channel)) problems.push(`${where}: channel must be the sales channel's id (sc_...), not its name`)
    else if (channels.has(channel)) problems.push(`${where}: channel ${channel} is there twice`)
    else channels.add(channel)
    if (typeof label !== "string" || !/^[a-z0-9-]+$/.test(label)) problems.push(`${where}: label must be small letters, digits and dashes`)
    else if (labels.has(label)) problems.push(`${where}: label ${label} is already used by another shop`)
    else labels.add(label)
    const check = production ? urlProblem : (name: string, value: string) => addressProblem(name, value, false)
    const wrong = typeof returnUrl === "string" ? check(`${where}: return_url`, returnUrl) : `${where}: return_url must be a full address (https://...)`
    if (wrong) problems.push(wrong)
    shops.push({ source: String(label), name: String(label), channelId: String(channel), returnUrl: String(returnUrl) })
  })
  return { shops, problems }
}

export const paystackShopsProblems = (env: Env, production = env.MEDUSA_ENV === "production"): string[] => readPaystackShops(env, production).problems

/**
 * Every shop that takes Paystack payments. The provider, the basket's check (middlewares.ts) and the
 * paid-without-order check all read this list, so a shop whose payments can start is always a shop
 * whose paid-without-order payments are reported.
 */
export function paystackShops(env: Env = process.env): PaystackShop[] {
  const { shops, problems } = readPaystackShops(env, env.MEDUSA_ENV === "production")
  return problems.length ? [...BUILT_IN_SHOPS] : [...BUILT_IN_SHOPS, ...shops]
}

// Stores of the storefront platform (CM-071, ./paystack-core.ts): the public half of the key it signs with.
function readCoreKeys(env: Env): { keys: KeyObject[]; problems: string[] } {
  const text = env.CORE_PUBLIC_KEYS?.trim()
  if (!text) return { keys: [], problems: [] }
  let list: unknown
  try { list = JSON.parse(text) } catch { list = null }
  if (!Array.isArray(list) || !list.length) return { keys: [], problems: [`CORE_PUBLIC_KEYS must be one line of JSON: [{"kty":"OKP","crv":"Ed25519","x":"..."}]`] }
  const keys: KeyObject[] = [], problems: string[] = []
  list.forEach((jwk: JsonWebKey | null, i) => {
    if (jwk?.d) return void problems.push(`CORE_PUBLIC_KEYS, key ${i + 1} is a PRIVATE key. Only the public half belongs here; make a new pair, because this one has been shown`)
    try {
      if (jwk?.kty !== "OKP" || jwk.crv !== "Ed25519") throw new Error()
      keys.push(createPublicKey({ key: jwk, format: "jwk" }))
    } catch { problems.push(`CORE_PUBLIC_KEYS, key ${i + 1} is not a public Ed25519 key`) }
  })
  return { keys, problems }
}

/** The platform's public keys: more than one only while the key is being changed. None when a key is wrong. */
export const coreKeys = (env: Env = process.env): KeyObject[] => { const { keys, problems } = readCoreKeys(env); return problems.length ? [] : keys }

/** What is wrong with the platform's settings; empty when right, or when off. Never repeats a key. */
export function coreProblems(env: Env): string[] {
  const { problems } = readCoreKeys(env)
  const url = env.CORE_URL?.trim(), key = env.CORE_QUOTE_KEY?.trim()
  if (!url !== !key) problems.push("CORE_URL and CORE_QUOTE_KEY belong together: set both, or neither")
  if (url && !/^https?:$/.test(URL.canParse(url) ? new URL(url).protocol : "")) problems.push("CORE_URL is not a full address")
  if (key && key.length < 32) problems.push("CORE_QUOTE_KEY must be at least 32 characters")
  return problems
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
    } catch {
      return [`SHOP_SIGN_IN_KEYS: the key of ${shop} is not a public P-256 key`]
    }
    const { channels } = key as { channels?: unknown }
    if (channels !== undefined && !(Array.isArray(channels) && channels.length && channels.every((id) => typeof id === "string" && /^sc_\w+$/.test(id)))) {
      return [`SHOP_SIGN_IN_KEYS: channels of ${shop} must be a list of its sales channels' ids (["sc_..."]), or left out`]
    }
    return []
  })
}

// The messages CETECH's own shop may get beside order.placed (CM-053, ./shop-messages.ts). Each is named in
// CETECH_ORDER_WEBHOOK_TOPICS before it is sent: the shop first built its address for order.placed alone.
export const SHOP_TOPICS = ["order.paid", "order.ready_to_collect", "order.sent", "order.canceled", "order.refunded"] as const
export type ShopTopic = (typeof SHOP_TOPICS)[number]

const topicsNamed = (env: Env) => (env.CETECH_ORDER_WEBHOOK_TOPICS ?? "").split(",").map((t) => t.trim()).filter(Boolean)

/** The messages the shop has asked for; none when the setting is empty. */
export function shopTopics(env: Env = process.env): ShopTopic[] {
  const named = topicsNamed(env)
  return SHOP_TOPICS.filter((topic) => named.includes(topic))
}

/** A name that is not a message would never be sent, and nobody would notice. */
export function shopTopicProblems(env: Env): string[] {
  return topicsNamed(env)
    .filter((name) => !SHOP_TOPICS.includes(name as ShopTopic))
    .map((name) => `CETECH_ORDER_WEBHOOK_TOPICS has "${name}"; it may hold ${SHOP_TOPICS.join(", ")} (order.placed is always sent)`)
}

// Each shop's secret for reading its own totals (CM-054, ./shop-totals.ts): {"<shop>": "<secret>"} on one line.
// The shops are paystackShops(), by label, so a shop of PAYSTACK_SHOPS (CM-051) can have its totals too, and a
// name nobody has stops the server.
const MIN_TOTALS_SECRET = 32

/** What is wrong with the secrets; empty when right, or when off. Never repeats a secret. */
export function totalsProblems(env: Env): string[] {
  const text = env.SHOP_TOTALS_SECRETS?.trim()
  if (!text) return []
  let secrets: unknown
  try { secrets = JSON.parse(text) } catch { secrets = null }
  if (!secrets || typeof secrets !== "object" || Array.isArray(secrets) || !Object.keys(secrets).length) {
    return ['SHOP_TOTALS_SECRETS must be one line of JSON: {"<shop>":"<secret>"}']
  }
  const named = Object.entries(secrets as Record<string, unknown>)
  const shops = paystackShops(env).map((s) => s.source)
  const problems = named.flatMap(([shop, secret]) => {
    if (!shops.includes(shop)) return [`SHOP_TOTALS_SECRETS names a shop that is not one of ${shops.join(", ")}`]
    if (typeof secret !== "string" || secret.length < MIN_TOTALS_SECRET || /\s/.test(secret)) return [`SHOP_TOTALS_SECRETS: the secret of ${shop} must be at least ${MIN_TOTALS_SECRET} characters, without spaces (openssl rand -hex 32)`]
    if (/^[ps]k_/.test(secret)) return [`SHOP_TOTALS_SECRETS: ${shop} has another kind of key. Make a secret for this alone (openssl rand -hex 32)`]
    return []
  })
  if (new Set(named.map(([, secret]) => secret)).size < named.length) problems.push("SHOP_TOTALS_SECRETS: every shop needs a secret of its own; two are the same")
  return problems
}

/** Each shop's secret, or null when totals are off or a secret is wrong. */
export function totalsSecrets(env: Env = process.env): Map<string, string> | null {
  const text = env.SHOP_TOTALS_SECRETS?.trim()
  return text && !totalsProblems(env).length ? new Map(Object.entries(JSON.parse(text))) : null
}

/** What is wrong with the staff's second sign-in step (CM-067, ./staff-access.ts); empty when right, or when off. */
export function secondStepProblems(env: Env): string[] {
  const key = env.AUTH_MFA_ENCRYPTION_KEY?.trim() ?? ""
  const mode = env.STAFF_SECOND_STEP?.trim() ?? ""
  const problems: string[] = []
  if (mode && mode !== "required") problems.push(`STAFF_SECOND_STEP is "${mode}"; use required, or leave it empty`)
  if (key && key.length < 32) problems.push("AUTH_MFA_ENCRYPTION_KEY must be at least 32 characters (openssl rand -hex 32)")
  if (key && [env.JWT_SECRET, env.COOKIE_SECRET].includes(key)) problems.push("AUTH_MFA_ENCRYPTION_KEY must differ from JWT_SECRET and COOKIE_SECRET")
  // Without the key nobody could switch the second step on, and everybody would be shut out.
  if (mode === "required" && !key) problems.push("STAFF_SECOND_STEP=required needs AUTH_MFA_ENCRYPTION_KEY")
  return problems
}
