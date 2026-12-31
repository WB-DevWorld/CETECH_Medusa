import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
// @ts-ignore: plain JavaScript, run on the servers without a build
import { howMany, pause, teller } from "../ops/cluster/serve.mjs"

test("the number of Medusas is 1 to 8, and one when nothing is set", () => {
  assert.deepEqual(["", undefined, " 2 ", "8"].map(howMany), [1, 1, 2, 8])
  for (const wrong of ["0", "9", "two", "1.5", "-1"]) assert.throws(() => howMany(wrong), /MEDUSA_PROCESSES/)
})

test("one that keeps failing is started again more and more slowly", () => {
  assert.deepEqual([pause(120_000, 0), pause(500, 1), pause(500, 3), pause(500, 20)], [0, 2000, 8000, 30_000])
})

// A stand-in for `medusa start`: it answers with its own number, and ends a request in the making first.
const program = `
const http = require("node:http")
if (process.env.BROKEN) process.exit(3)
const server = http.createServer((q, r) => { if (q.url === "/hang") for (;;); if (q.url === "/die") process.kill(process.pid, "SIGKILL"); setTimeout(() => r.end(String(process.pid)), q.url === "/slow" ? 700 : 0) })
server.listen(Number(process.argv[process.argv.indexOf("-p") + 1]), "127.0.0.1")
process.on("SIGTERM", () => server.close(() => process.exit(0)))`

function run(port: number, env = {}) {
  const cli = join(mkdtempSync(join(tmpdir(), "serve-")), "cli.cjs")
  writeFileSync(cli, program)
  const child = spawn(process.execPath, ["ops/cluster/serve.mjs", "-p", String(port)], { env: { ...process.env, MEDUSA_CLI: cli, MEDUSA_PROCESSES: "2", ...env }, stdio: "ignore" })
  return { child, ended: new Promise<number | null>((resolve) => child.on("exit", resolve)) }
}
// With a limit: the one connection handed to a program that hangs is never answered.
const ask = (port: number, path = "/") => fetch(`http://127.0.0.1:${port}${path}`, { headers: { connection: "close" }, signal: AbortSignal.timeout(1500) }).then((r) => r.text(), () => "")
/** The process numbers that answer, asked until `enough` or for 8 seconds. */
async function answering(port: number, enough: (seen: Set<string>) => boolean) {
  const seen = new Set<string>()
  for (let i = 0; i < 160 && !enough(seen); i++) {
    const who = await ask(port)
    if (who) seen.add(who)
    await new Promise((r) => setTimeout(r, 50))
  }
  return seen
}

test("two answer on one address, one that dies is replaced, and a stop waits for the open request", async () => {
  const { child, ended } = run(39471)
  try {
    const first = await answering(39471, (seen) => seen.size === 2)
    assert.equal(first.size, 2)
    await ask(39471, "/die")
    assert.ok(await ask(39471), "the other one still answers")
    const now = await answering(39471, (seen) => [...seen].some((who) => !first.has(who)))
    assert.ok([...now].some((who) => !first.has(who)), "a new one answers too")
    const open = ask(39471, "/slow")
    await new Promise((r) => setTimeout(r, 200))
    child.kill("SIGTERM")
    assert.ok(await open, "the open request got its answer")
    assert.equal(await ended, 0)
  } finally { child.kill("SIGKILL") }
})

test("one that hangs is ended and replaced, and the other answers meanwhile", async () => {
  const { child } = run(39473, { MEDUSA_HANG_SECONDS: "2" })
  try {
    const first = await answering(39473, (seen) => seen.size === 2)
    void ask(39473, "/hang")
    const now = await answering(39473, (seen) => [...seen].some((who) => !first.has(who)))
    assert.ok([...now].some((who) => !first.has(who)))
  } finally { child.kill("SIGKILL") }
})

test("the owner is told once an hour, not at every crash", async () => {
  const sent: string[] = []
  let now = 0
  const tell = teller({ ALERT_WEBHOOK_URL: "https://ntfy.example.test/x", NODE_NAME: "node1" }, async (_url: string, o: { body: string }) => { sent.push(o.body) }, () => now)
  await tell("one"); await tell("two"); now = 3_600_000; await tell("three")
  assert.equal(sent.length, 2)
  assert.match(sent[0], /\[CETECH Medusa node1\] one/)
  assert.match(sent[1], /three/)
  await teller({}, async () => { throw new Error("must not send") })("nothing")
})

test("when none can start, the container ends, so that somebody hears of it", async () => {
  assert.equal(await run(39472, { BROKEN: "1" }).ended, 3)
})
