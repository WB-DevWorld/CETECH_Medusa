// Runs several Medusa web servers on one address, one for each processor core we give it (CM-074). One
// Medusa uses one core only, so on a server with four cores a busy shop waited while the others were idle.
//   MEDUSA_PROCESSES=2 node serve.mjs -H <address> -p 9000
// Every one is the ordinary `medusa start` with the arguments and settings given here. Medusa's own
// `--cluster` is not used: in 2.24.3 it does not pass a stop on to its servers, so orders in the making
// would be cut off after 45 seconds, and a server it starts again after a crash never begins its work.
//
// The container's health check can't see that one of several is missing, because the others answer it. So this
// program looks itself: one that ends is started again, one that gives no sign of life for a minute is ended
// first, and the owner is told, at most once an hour.
import cluster from "node:cluster"
import { fileURLToPath, pathToFileURL } from "node:url"
import { alertBody } from "../monitor.mjs"

/** 1 to 8; anything else is a mistake in the settings and refuses to start. */
export function howMany(value) {
  const text = String(value ?? "").trim() || "1"
  if (!/^[1-8]$/.test(text)) throw new Error(`MEDUSA_PROCESSES must be a number from 1 to 8, not "${text}"`)
  return Number(text)
}

/** How long to wait before starting one again: at once after a good run, then longer, at most 30 seconds. */
export const pause = (ranMs, failures) => (ranMs > 60_000 ? 0 : Math.min(30_000, 1000 * 2 ** failures))

const HOUR = 60 * 60_000
/** Tells the owner, at most once an hour. The log has every line. */
export function teller(env, fetchFn = fetch, now = Date.now) {
  let last = -Infinity
  return async (text) => {
    if (!env.ALERT_WEBHOOK_URL || now() - last < HOUR) return
    last = now()
    const { contentType, body } = alertBody(env.ALERT_WEBHOOK_URL, `[${env.MONITOR_NAME || "CETECH Medusa"}${env.NODE_NAME ? ` ${env.NODE_NAME}` : ""}] ${text}`)
    await fetchFn(env.ALERT_WEBHOOK_URL, { method: "POST", headers: { "content-type": contentType }, body, signal: AbortSignal.timeout(10_000) })
      .catch((e) => console.log(`serve: could not reach the alert channel (${e.message})`))
  }
}

/** Runs in each Medusa before its own code: a sign of life, which stops when the program hangs. */
const ALIVE = `data:text/javascript,const alive=()=>process.connected&&process.send("alive");alive();setInterval(alive,1000).unref()`
/** Seconds in which one must begin. */
const STARTING = 300

export function serve({ count, exec, args, hangSeconds = 60, tell = async () => {}, log = console.log, exit = process.exit }) {
  let stopping = false, failures = 0
  const running = new Set(), waiting = new Set()
  cluster.setupPrimary({ exec, args, execArgv: [...process.execArgv, "--import", ALIVE] })
  const start = () => {
    const began = Date.now(), one = cluster.fork()
    running.add(one)
    // Counted in looks, not by the clock: after a pause of the whole server nobody is ended by mistake.
    let silent = -STARTING // until its first sign
    one.on("message", (message) => { if (message === "alive") silent = 0 })
    const look = setInterval(() => {
      if (++silent <= hangSeconds) return
      log(`A Medusa process has not answered for ${hangSeconds} s and is ended`)
      one.process.kill("SIGKILL")
    }, 1000)
    one.on("exit", (code, signal) => {
      running.delete(one)
      clearInterval(look)
      if (stopping) return void (running.size || exit(0))
      const ran = Date.now() - began
      failures = ran > 60_000 ? 0 : failures + 1
      // None left and none that ever ran well: the container ends, so that Docker and the alerts see it.
      if (!running.size && failures >= count) return exit(code || 1)
      const ms = pause(ran, failures)
      const what = `A Medusa process ended (${signal ?? code}) after ${Math.round(ran / 1000)} s; another starts in ${ms / 1000} s`
      log(what)
      void tell(`${what}. ${running.size} of ${count} are running, so the shop is open${running.size ? " but slower" : " only on the other servers"}. If this comes again, look at the medusa service's log.`)
      const timer = setTimeout(() => { waiting.delete(timer); start() }, ms)
      waiting.add(timer)
    })
  }
  const stop = () => {
    if (stopping) return
    stopping = true
    for (const timer of waiting) clearTimeout(timer)
    if (!running.size) return exit(0)
    // Each finishes the orders it is making (CM-055), then ends by itself.
    for (const worker of running) worker.process.kill("SIGTERM")
  }
  process.on("SIGTERM", stop)
  process.on("SIGINT", stop)
  for (let i = 0; i < count; i++) start()
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const exec = process.env.MEDUSA_CLI || fileURLToPath(new URL("file:///srv/node_modules/@medusajs/cli/cli.js"))
  serve({ count: howMany(process.env.MEDUSA_PROCESSES), exec, args: ["start", ...process.argv.slice(2)], hangSeconds: Number(process.env.MEDUSA_HANG_SECONDS) || 60, tell: teller(process.env) })
}
