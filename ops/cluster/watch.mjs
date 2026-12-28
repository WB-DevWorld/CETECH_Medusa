// Watches the three production servers (the `watch` service of ops/compose.cluster.yml) and tells
// ALERT_WEBHOOK_URL when one is lost, when another takes over and when it is back. Takeover needs
// nobody, but a lost server must still be brought back: while it is away, a second loss stops the shop.
// It runs on all three. The server holding the main database speaks; if there is none, each one does.
// It reuses the message rules of ops/monitor.mjs (repeat every 6 hours, say when fixed).
import { readdir, stat, statfs } from "node:fs/promises"
import { connect } from "node:net"
import { alertBody, decide, newestAgeHours } from "../monitor.mjs"

const MAX_LAG_BYTES = 64 * 1024 * 1024

/** The failures in what was seen of the three servers. Pure. */
export function problems(seen) {
  const failures = {}
  for (const s of seen.servers) {
    const down = Object.entries(s.parts).filter(([, ok]) => !ok).map(([part]) => part)
    if (down.length === Object.keys(s.parts).length) failures[`${s.name}`] = "the whole server does not answer"
    else for (const part of down) failures[`${s.name} ${part}`] = "does not answer"
  }
  const members = seen.members ?? []
  if (!members.some((m) => ["leader", "primary"].includes(m.role) && m.state === "running")) failures["Main database"] = "no server holds it: the shop cannot sell"
  for (const m of members) {
    if (["leader", "primary"].includes(m.role)) continue
    if (m.state !== "streaming") failures[`${m.name} database copy`] = `not following the main one (${m.state})`
    else if (Number(m.lag) > MAX_LAG_BYTES) failures[`${m.name} database copy`] = `behind by ${Math.round(m.lag / 1048576)} MB`
  }
  if (members.length > 1 && !members.some((m) => ["sync_standby", "quorum_standby"].includes(m.role))) failures["Safe copy"] = "no second server confirms each order right now"
  if (seen.diskFree < seen.diskMin) failures[`${seen.me} disk`] = `${seen.diskFree.toFixed(1)}% free (limit ${seen.diskMin}%)`
  if (seen.backupAge > seen.backupMax) failures[`${seen.me} backup`] = seen.backupAge === Infinity ? "no dump yet" : `newest dump is ${seen.backupAge.toFixed(1)} hours old`
  return failures
}

const http = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
  return res.ok ? res : Promise.reject(new Error(String(res.status)))
}
// A made-up key is refused only after Medusa has looked it up, so any answer under 500 proves that the
// shop reaches the main database. /health answers without it, also when nobody can buy.
const sells = (ip) => fetch(`http://${ip}:9000/store/regions`, { headers: { "x-publishable-api-key": "pk_watch" }, signal: AbortSignal.timeout(8000) })
  .then((res) => (res.status < 500 ? res : Promise.reject(new Error(String(res.status)))))
const answers = (promise) => promise.then(() => true, () => false)
const port = (host, p) => new Promise((resolve, reject) => {
  const s = connect({ host, port: p, timeout: 4000 }, () => { s.destroy(); resolve() })
  s.on("timeout", () => s.destroy(new Error("no answer")))
  s.on("error", reject)
})

async function look(env) {
  const servers = await Promise.all([1, 2, 3].map(async (n) => {
    const ip = env[`NODE${n}_IP`]
    const [vote, database, queue, shop, worker, web] = await Promise.all([
      answers(http(`http://${ip}:2379/health`)), answers(Promise.all([http(`http://${ip}:8008/health`), port(ip, 5432)])), answers(port(ip, 6379)),
      answers(sells(ip)), answers(http(`http://${ip}:9001/health`)), answers(port(ip, 8443)),
    ])
    return { name: `node${n}`, ip, parts: { vote, database, Redis: queue, shop, worker, https: web } }
  }))
  let members = []
  for (const s of servers) {
    try { members = (await (await http(`http://${s.ip}:8008/cluster`)).json()).members ?? []; break } catch { /* ask the next one */ }
  }
  const disk = await statfs("/backups")
  const names = await readdir("/backups")
  const files = await Promise.all(names.map(async (name) => ({ name, mtimeMs: (await stat(`/backups/${name}`)).mtimeMs })))
  return {
    me: env.NODE_NAME, servers, members,
    diskFree: (disk.bavail / disk.blocks) * 100, diskMin: Number(env.DISK_MIN_FREE_PERCENT || 20),
    backupAge: newestAgeHours(files, Date.now()), backupMax: Number(env.BACKUP_MAX_AGE_HOURS || 8),
  }
}

async function send(env, text) {
  console.log(text)
  if (!env.ALERT_WEBHOOK_URL) return
  try {
    const { contentType, body } = alertBody(env.ALERT_WEBHOOK_URL, text)
    const res = await fetch(env.ALERT_WEBHOOK_URL, { method: "POST", headers: { "content-type": contentType }, body, signal: AbortSignal.timeout(10_000) })
    if (!res.ok) console.log(`watch: the alert channel answered ${res.status}`)
  } catch (e) {
    console.log(`watch: could not reach the alert channel (${e.message})`)
  }
}

async function main(env) {
  const every = Number(env.WATCH_EVERY_SECONDS || 20) * 1000
  // Long enough for this server's own parts to start, short enough not to miss the next loss: on 24 Dec
  // the main server had just restarted, and a 5 minute wait hid another server's 2 minute absence.
  await new Promise((r) => setTimeout(r, Number(env.WATCH_FIRST_DELAY_SECONDS || 60) * 1000))
  let state = { failing: new Map() }
  let before = {}
  let main = null
  for (;;) {
    const seen = await look(env)
    const now = problems(seen)
    // Reported only when seen twice running, so a restart of a moment is not an alarm.
    const lasting = Object.fromEntries(Object.entries(now).filter(([name]) => name in before || state.failing.has(name)))
    before = now
    const decided = decide(lasting, state, Date.now())
    state = decided.state
    const leader = seen.members.find((m) => ["leader", "primary"].includes(m.role))?.name ?? null
    const messages = [...decided.messages]
    if (leader && main && leader !== main) messages.unshift(`TAKEN OVER: the main database moved from ${main} to ${leader}`)
    if (leader) main = leader
    // Disk and backup are this server's own news, so it tells them itself.
    const mine = messages.filter((m) => m.includes(` ${env.NODE_NAME} disk`) || m.includes(` ${env.NODE_NAME} backup`))
    const out = !leader || leader === env.NODE_NAME ? messages : mine
    if (out.length) await send(env, `[${env.MONITOR_NAME}]\n${out.join("\n")}`)
    else console.log(`watch: ${new Date().toISOString()} main database ${leader ?? "nowhere"}; ${Object.keys(now).join(", ") || "all well"}`)
    await new Promise((r) => setTimeout(r, every))
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.env).catch((e) => { console.error("watch stopped:", e); process.exit(1) })
}
