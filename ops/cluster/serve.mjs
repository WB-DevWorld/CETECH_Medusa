// Runs several Medusa web servers on one address, one for each processor core we give it (CM-074). One
// Medusa uses one core only, so on a server with four cores a busy shop waited while the others were idle.
//   MEDUSA_PROCESSES=2 node serve.mjs -H <address> -p 9000
// Every one is the ordinary `medusa start` with the arguments and settings given here. Medusa's own
// `--cluster` is not used: in 2.24.3 it does not pass a stop on to its servers, so orders in the making
// would be cut off after 45 seconds, and a server it starts again after a crash never begins its work.
import cluster from "node:cluster"
import { fileURLToPath, pathToFileURL } from "node:url"

/** 1 to 8; anything else is a mistake in the settings and refuses to start. */
export function howMany(value) {
  const text = String(value ?? "").trim() || "1"
  if (!/^[1-8]$/.test(text)) throw new Error(`MEDUSA_PROCESSES must be a number from 1 to 8, not "${text}"`)
  return Number(text)
}

/** How long to wait before starting one again: at once after a good run, then longer, at most 30 seconds. */
export const pause = (ranMs, failures) => (ranMs > 60_000 ? 0 : Math.min(30_000, 1000 * 2 ** failures))

export function serve({ count, exec, args, log = console.log, exit = process.exit }) {
  let stopping = false, failures = 0
  const running = new Set(), waiting = new Set()
  cluster.setupPrimary({ exec, args })
  const start = () => {
    const began = Date.now(), one = cluster.fork()
    running.add(one)
    one.on("exit", (code, signal) => {
      running.delete(one)
      if (stopping) return void (running.size || exit(0))
      const ran = Date.now() - began
      failures = ran > 60_000 ? 0 : failures + 1
      // None left and none that ever ran well: the container ends, so that Docker and the alerts see it.
      if (!running.size && failures >= count) return exit(code || 1)
      const ms = pause(ran, failures)
      log(`A Medusa process ended (${signal ?? code}) after ${Math.round(ran / 1000)} s; another starts in ${ms / 1000} s`)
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
  serve({ count: howMany(process.env.MEDUSA_PROCESSES), exec, args: ["start", ...process.argv.slice(2)] })
}
