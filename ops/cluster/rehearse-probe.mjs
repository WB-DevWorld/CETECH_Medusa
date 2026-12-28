// The pretend shopper of rehearse.sh: twice a second, through the load balancer, it reads the Store
// API and saves a basket. It keeps the id of every basket the shop confirmed, and when it was refused.
//   run <address> <host> <publishable key> | mark | outages | ids | answers
import { appendFileSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { request } from "node:https"

const [, , what, address, host, key] = process.argv
const LOG = "/tmp/probe.jsonl"
const MARK = "/tmp/probe.mark"

function call(method, path, body) {
  return new Promise((resolve, reject) => {
    const req = request({ host: address, servername: host, method, path, rejectUnauthorized: false, agent: false, timeout: 4000,
      headers: { host, "x-publishable-api-key": key, "content-type": "application/json" } }, (res) => {
      let text = ""
      res.on("data", (d) => (text += d)).on("end", () => (res.statusCode === 200 ? resolve(JSON.parse(text)) : reject(new Error(String(res.statusCode)))))
    })
    req.on("timeout", () => req.destroy(new Error("no answer")))
    req.on("error", reject)
    req.end(body && JSON.stringify(body))
  })
}
const lines = () => readFileSync(LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l))

if (what === "run") {
  const { regions } = await call("GET", "/store/regions")
  const log = (o) => appendFileSync(LOG, JSON.stringify(o) + "\n")
  setInterval(async () => {
    const t = Date.now()
    call("GET", "/store/regions").then(() => log({ t, k: "read", ok: true }), (e) => log({ t, k: "read", ok: false, e: e.message }))
    call("POST", "/store/carts", { region_id: regions[0].id }).then((r) => log({ t, k: "save", ok: true, id: r.cart.id }), (e) => log({ t, k: "save", ok: false, e: e.message }))
  }, 500)
} else if (what === "mark") {
  writeFileSync(MARK, String(Date.now()))
} else if (what === "ids") {
  for (const l of lines()) if (l.id) console.log(l.id)
} else if (what === "answers") { // did the last four tries all work?
  process.exit(lines().slice(-4).every((l) => l.ok) ? 0 : 1)
} else if (what === "outages") {
  const from = existsSync(MARK) ? Number(readFileSync(MARK, "utf8")) : 0
  for (const k of ["read", "save"]) {
    const rows = lines().filter((l) => l.k === k && l.t >= from).sort((a, b) => a.t - b.t)
    const bad = rows.filter((l) => !l.ok)
    const span = bad.length ? (bad.at(-1).t - bad[0].t) / 1000 + 0.5 : 0
    // The longest unbroken run without one success.
    let longest = 0, start = null
    for (const l of rows) { if (l.ok) start = null; else { start ??= l.t; longest = Math.max(longest, (l.t - start) / 1000 + 0.5) } }
    const why = Object.entries(bad.reduce((a, l) => ({ ...a, [l.e]: (a[l.e] ?? 0) + 1 }), {})).map(([e, n]) => `${e} x${n}`).join(", ")
    console.log(`  ${k}: ${rows.length} tries, ${bad.length} failed; longest gap ${longest} s; first to last failure ${span} s${why ? ` (${why})` : ""}`)
  }
}
