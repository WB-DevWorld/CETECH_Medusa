// CETECH Medusa's in-server watcher (the medusa-monitor service of compose.production.yml).
// Every CHECK_EVERY_SECONDS (default 300) it checks, from inside the project's private network:
//   1. Medusa answers /health;
//   2. with MONITOR_PUBLISHABLE_KEY set: the Store API gives the Ghana region, Paystack is
//      offered there, and at least one product is for sale;
//   3. the newest database dump is younger than BACKUP_MAX_AGE_HOURS (default 26);
//   4. the server's disk has at least DISK_MIN_FREE_PERCENT free (default 15).
// When a check starts failing it posts to ALERT_WEBHOOK_URL (Slack, Discord, Google Chat or ntfy;
// the same formats as src/lib/alerts.ts), repeats every 6 hours while it fails, and says when it
// is fixed. Every result is also in this service's log. It needs only Node (no packages) and sees
// the backups volume read-only. It cannot see if the whole server is down: the external uptime
// check (.github/workflows/uptime.yml or an uptime service) covers that. docs/handover/MONITORING.md.

import { readdir, stat, statfs } from "node:fs/promises"

export function alertBody(url, text) {
  let host = ""
  try { host = new URL(url).hostname } catch { /* default */ }
  if (host === "ntfy.sh" || host.startsWith("ntfy.")) return { contentType: "text/plain; charset=utf-8", body: text }
  if (host.endsWith("discord.com") || host.endsWith("discordapp.com")) return { contentType: "application/json", body: JSON.stringify({ content: text.slice(0, 1900) }) }
  return { contentType: "application/json", body: JSON.stringify({ text }) }
}

const REPEAT_MS = 6 * 60 * 60_000

/** What to send, given the failures now and the state kept from the last round. Pure. */
export function decide(failures, state, now) {
  const messages = []
  const next = { failing: new Map(state.failing) }
  for (const [name, detail] of Object.entries(failures)) {
    const since = state.failing.get(name)
    if (!since) {
      messages.push(`FAILING: ${name}: ${detail}`)
      next.failing.set(name, { at: now, lastSent: now })
    } else if (now - since.lastSent >= REPEAT_MS) {
      messages.push(`STILL FAILING (since ${new Date(since.at).toISOString()}): ${name}: ${detail}`)
      next.failing.set(name, { ...since, lastSent: now })
    }
  }
  for (const name of state.failing.keys()) {
    if (!(name in failures)) {
      messages.push(`FIXED: ${name}`)
      next.failing.delete(name)
    }
  }
  return { messages, state: next }
}

export function newestAgeHours(files, now) {
  const dumps = files.filter((f) => /^cetech_medusa-.*\.dump$/.test(f.name))
  if (!dumps.length) return Infinity
  return (now - Math.max(...dumps.map((f) => f.mtimeMs))) / 3_600_000
}

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).pathname}`)
  return res.json()
}

async function runChecks(env) {
  const base = (env.MEDUSA_INTERNAL_URL || "http://medusa:9000").replace(/\/$/, "")
  const failures = {}
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) failures["Medusa health"] = `answered ${res.status}`
  } catch (e) {
    failures["Medusa health"] = `no answer (${e.message})`
  }
  if (env.MONITOR_PUBLISHABLE_KEY && !failures["Medusa health"]) {
    const headers = { "x-publishable-api-key": env.MONITOR_PUBLISHABLE_KEY }
    try {
      const { regions } = await getJson(`${base}/store/regions`, headers)
      const ghana = (regions ?? []).find((r) => r.currency_code === "ghs")
      if (!ghana) failures["Store API"] = "no Ghana region in cedis"
      else {
        const { payment_providers } = await getJson(`${base}/store/payment-providers?region_id=${ghana.id}`, headers)
        if (!(payment_providers ?? []).some((p) => p.id === "pp_matlao-paystack_paystack")) failures["Paystack offered"] = "Paystack is not offered in the Ghana region"
        const { count } = await getJson(`${base}/store/products?limit=1&fields=id`, headers)
        if (!count) failures["Products for sale"] = "the Store API lists no products"
      }
    } catch (e) {
      failures["Store API"] = e.message
    }
  }
  const dir = env.BACKUP_DIR || "/backups"
  try {
    const names = await readdir(dir)
    const files = await Promise.all(names.map(async (name) => ({ name, mtimeMs: (await stat(`${dir}/${name}`)).mtimeMs })))
    const age = newestAgeHours(files, Date.now())
    const max = Number(env.BACKUP_MAX_AGE_HOURS || 26)
    if (age > max) failures["Database backup"] = age === Infinity ? "no dump in the backups volume" : `newest dump is ${age.toFixed(1)} hours old (limit ${max})`
    const fs = await statfs(dir)
    const free = (fs.bavail / fs.blocks) * 100
    const min = Number(env.DISK_MIN_FREE_PERCENT || 15)
    if (free < min) failures["Disk space"] = `${free.toFixed(1)}% free (limit ${min}%)`
  } catch (e) {
    failures["Database backup"] = `cannot read ${dir} (${e.message})`
  }
  return failures
}

async function send(env, text) {
  console.log(text)
  if (!env.ALERT_WEBHOOK_URL) return
  try {
    const { contentType, body } = alertBody(env.ALERT_WEBHOOK_URL, text)
    const res = await fetch(env.ALERT_WEBHOOK_URL, { method: "POST", headers: { "content-type": contentType }, body, signal: AbortSignal.timeout(10_000) })
    if (!res.ok) console.log(`monitor: the alert channel answered ${res.status}`)
  } catch (e) {
    console.log(`monitor: could not reach the alert channel (${e.message})`)
  }
}

async function main(env) {
  const name = env.MONITOR_NAME || "CETECH Medusa"
  const every = Math.max(60, Number(env.CHECK_EVERY_SECONDS || 300)) * 1000
  let state = { failing: new Map() }
  await send(env, `[${name}] monitor started: checking every ${every / 1000} s${env.MONITOR_PUBLISHABLE_KEY ? " (with Store API checks)" : ""}.`)
  // Give Medusa time to start before the first round.
  await new Promise((r) => setTimeout(r, Number(env.MONITOR_FIRST_DELAY_SECONDS || 180) * 1000))
  for (;;) {
    const failures = await runChecks(env)
    const decided = decide(failures, state, Date.now())
    state = decided.state
    if (decided.messages.length) await send(env, `[${name}]\n${decided.messages.join("\n")}`)
    else console.log(`monitor: ${new Date().toISOString()} ${Object.keys(failures).length ? "still failing: " + Object.keys(failures).join(", ") : "all checks pass"}`)
    await new Promise((r) => setTimeout(r, every))
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.env).catch((e) => {
    console.error("monitor stopped:", e)
    process.exit(1)
  })
}
