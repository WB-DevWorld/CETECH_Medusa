import { defineConfig, loadEnv } from "@medusajs/framework/utils"
import { EVENT_JOBS, EVENT_WORKER } from "./src/lib/event-retries"
import { assertLaunchSettings, paystackShops } from "./src/lib/launch-checks"

loadEnv(process.env.NODE_ENV || "development", process.cwd())

// Refuses to start with unsafe settings: a live Paystack key outside production, or on
// production (MEDUSA_ENV=production) a test key, staging or http addresses, the simulated
// payment provider or sample products. See src/lib/launch-checks.ts.
assertLaunchSettings(process.env)

// CETECH's own shop for Matlao (M-117). Medusa owns carts, checkout, holds and online
// orders; ERPNext owns stock on hand and the books, joined by the Commerce Bridge.
const production = process.env.NODE_ENV === "production"
const redisUrl = process.env.REDIS_URL

function required(name: string): string {
  const value = process.env[name]
  if (production && (!value || value === "change-me" || value === "supersecret")) {
    throw new Error(`${name} must be set to a real secret in production`)
  }
  return value || "supersecret"
}

const modules: Record<string, unknown>[] = [
  // Ghana's VAT, NHIL and GETFund as three tax lines (tp_ghana_ghana); see src/lib/ghana-tax.ts.
  { resolve: "@medusajs/medusa/tax", options: { providers: [{ resolve: "./src/modules/ghana-tax", id: "ghana" }] } },
  // Which cart pays which Matlao plan invoice (CM-032); see src/lib/matlao-plans.ts.
  { resolve: "./src/modules/matlao-plan-payment" },
  // Messages to the Commerce Bridge and Matlao, in lines of their own (CM-066).
  { resolve: "./src/modules/outgoing", dependencies: ["fulfillment"], options: { redisUrl } },
]

// Manual Mobile Money (CM-033): its own table, always present so its migration runs everywhere.
modules.push({ resolve: "./src/modules/momo" })
// Who changed what in the admin (CM-049); see src/lib/staff-changes.ts.
modules.push({ resolve: "./src/modules/staff-change" })
// The newest payment rules seen for each store of the storefront platform (CM-071); see src/lib/store-core.ts.
modules.push({ resolve: "./src/modules/store-core" })

const paymentProviders: Record<string, unknown>[] = []
if (process.env.PAYSTACK_SECRET_KEY) {
  paymentProviders.push({
    resolve: "./src/modules/matlao-paystack",
    id: "paystack",
    options: {
      secret_key: process.env.PAYSTACK_SECRET_KEY,
      callback_url: process.env.PAYSTACK_CALLBACK_URL,
      cetech_callback_url: process.env.PAYSTACK_CETECH_CALLBACK_URL,
      shops: paystackShops(process.env),
      plans_callback_url: process.env.MATLAO_PLANS_RETURN_URL,
    },
  })
}
// Offered only when the shop's MoMo account is set (the owner types it): pp_momo_momo.
if (process.env.MOMO_ACCOUNT_NUMBER && process.env.MOMO_ACCOUNT_NAME) {
  paymentProviders.push({ resolve: "./src/modules/momo-provider", id: "momo" })
}
if (paymentProviders.length) {
  modules.push({ resolve: "@medusajs/medusa/payment", options: { providers: paymentProviders } })
}

// Signing in. Staff: a password and, once a person has switched it on in their profile, a code from their phone
// (CM-067). Its secrets are kept in the database, locked with AUTH_MFA_ENCRYPTION_KEY; without that key nobody
// can switch it on. Switching it off asks for a code too, so an open screen is not enough.
// Customers who signed in to one of our shops with AccessLobby (CM-036): src/lib/shop-sign-in.ts.
const shopSignInKeys = process.env.SHOP_SIGN_IN_KEYS?.trim()
modules.push({
  resolve: "@medusajs/medusa/auth",
  options: {
    mfa: {
      encryption_key: process.env.AUTH_MFA_ENCRYPTION_KEY?.trim() || undefined,
      disable_policy: "challenge",
      providers: [{ id: "totp", options: { issuer: process.env.MEDUSA_ENV === "production" ? "CETECH Medusa" : "CETECH Medusa (test)" } }],
    },
    providers: [
      { resolve: "@medusajs/medusa/auth-emailpass", id: "emailpass" },
      ...(shopSignInKeys ? [{ resolve: "./src/modules/shop-sign-in", id: "shop", options: { keys: shopSignInKeys } }] : []),
    ],
  },
})

// Uploaded pictures and files in a bucket (S3-compatible), needed once Medusa runs on more than one
// server (CM-034). Without S3_BUCKET, Medusa's own default: a folder on this server.
if (process.env.S3_BUCKET) {
  modules.push({
    resolve: "@medusajs/medusa/file",
    options: {
      providers: [{
        resolve: "@medusajs/medusa/file-s3",
        id: "s3",
        options: {
          file_url: process.env.S3_FILE_URL,
          access_key_id: process.env.S3_ACCESS_KEY_ID,
          secret_access_key: process.env.S3_SECRET_ACCESS_KEY,
          region: process.env.S3_REGION,
          bucket: process.env.S3_BUCKET,
          endpoint: process.env.S3_ENDPOINT,
        },
      }],
    },
  })
}

// With Redis, events, workflows, cache and locks survive a restart and work across
// processes, which production needs. Without it (local work), Medusa's in-memory ones.
if (redisUrl) {
  modules.push(
    { resolve: "@medusajs/medusa/event-bus-redis", options: { redisUrl, jobOptions: EVENT_JOBS, workerOptions: EVENT_WORKER } },
    { resolve: "@medusajs/medusa/workflow-engine-redis", options: { redis: { redisUrl } } },
    { resolve: "@medusajs/medusa/caching", options: { providers: [{ resolve: "@medusajs/caching-redis", id: "caching-redis", is_default: true, options: { redisUrl } }] } },
    { resolve: "@medusajs/medusa/locking", options: { providers: [{ resolve: "@medusajs/medusa/locking-redis", id: "locking-redis", is_default: true, options: { redisUrl } }] } },
  )
}

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl,
    workerMode: (process.env.MEDUSA_WORKER_MODE as "shared" | "worker" | "server") || "shared",
    http: {
      storeCors: process.env.STORE_CORS || "http://localhost:3000",
      adminCors: process.env.ADMIN_CORS || "http://localhost:9000",
      authCors: process.env.AUTH_CORS || "http://localhost:9000",
      jwtSecret: required("JWT_SECRET"),
      cookieSecret: required("COOKIE_SECRET"),
      // Which ways of signing in each kind of user has: staff by password, customers through a shop with a
      // key (CM-036). Keep both entries, also when one is empty.
      authMethodsPerActor: { user: ["emailpass"], customer: shopSignInKeys ? ["shop"] : [] },
    },
  },
  admin: {
    disable: process.env.MEDUSA_DISABLE_ADMIN === "true",
    backendUrl: process.env.MEDUSA_BACKEND_URL,
  },
  modules,
})
