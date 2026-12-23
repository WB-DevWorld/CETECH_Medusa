// CI and local work only: sends this process's calls for api.paystack.co to the pretend Paystack that
// scripts/smoke-plans.mjs runs on this machine, so no test ever reaches the real one.
//   NODE_OPTIONS="--require ./scripts/fake-paystack.cjs" pnpm dev
if (process.env.MEDUSA_ENV === "production") throw new Error("The pretend Paystack must never run on production")
const http = require("node:http")
const https = require("node:https")
const PORT = 9922
const HOST = "api.paystack.co"

const realRequest = https.request
https.request = function (options, ...rest) {
  const host = options && (options.hostname || options.host)
  if (host !== HOST) return realRequest.call(this, options, ...rest)
  return http.request({ ...options, protocol: "http:", host: "127.0.0.1", hostname: "127.0.0.1", port: PORT, agent: undefined, agents: undefined }, ...rest)
}

const realFetch = globalThis.fetch
globalThis.fetch = (input, init) =>
  typeof input === "string" && input.startsWith(`https://${HOST}/`) ? realFetch(input.replace(`https://${HOST}`, `http://127.0.0.1:${PORT}`), init) : realFetch(input, init)
