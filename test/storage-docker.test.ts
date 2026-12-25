import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { promisify } from "node:util"
// @ts-ignore: plain JavaScript, run on the servers without a build
import { classify } from "../ops/storage/classify.mjs"
// @ts-ignore
import { takeSnapshot } from "../ops/storage/report.mjs"
// @ts-ignore
import { runCleanup } from "../ops/storage/gate.mjs"

// The storage rules against a real Docker, with an app that serves and saves throughout. Only with
// STORAGE_DOCKER_TEST=1 (CI sets it). It makes and removes only things with its own one-time name.
const skip = process.env.STORAGE_DOCKER_TEST !== "1" && "set STORAGE_DOCKER_TEST=1 to use this machine's Docker"
const BASE = "redis:7-bookworm"
const name = `storage-test-${process.pid}-${Date.now()}`
const repository = `localhost/${name}`
const app = `${name}-app`
const volume = `${name}-data`
const dir = mkdtempSync(join(tmpdir(), "storage-docker-"))
const docker = async (...args: string[]) => (await promisify(execFile)("docker", args)).stdout.trim()
const idOf = (ref: string) => docker("image", "inspect", "-f", "{{.Id}}", ref)
const imageIds = async () => (await docker("image", "ls", "-aq", "--no-trunc")).split("\n").sort()
const policy = { graceHours: 72, keepNewest: 3, neverRemoveLabel: "cetech.storage.keep", ownProjects: [], ownRepositories: [repository] }
// The images are minutes old, so the rules are asked as if it were a month later.
const clock = () => Date.now() + 30 * 86_400_000
const ids: Record<string, string> = {}

const clean = (over = {}) => {
  const log: any[] = []
  return runCleanup({
    policy, clock, dryRun: false, lockPath: join(dir, "lock"), snapshot: () => takeSnapshot(), busy: async () => null,
    audit: async (e: any) => { log.push(e) }, remove: (id: string) => docker("image", "rm", id),
    approval: { by: "the test", ids: [ids.r1, ids.r2, ids.r3], until: clock() + 3_600_000 }, ...over,
  }).then((result: any) => ({ ...result, log }))
}

before(async () => {
  if (skip) return
  await docker("pull", "-q", BASE)
  for (const n of [1, 2, 3, 4, 5, 6]) {
    writeFileSync(join(dir, "Dockerfile"), `FROM ${BASE}\nRUN echo ${name} ${n} > /release\n`)
    await docker("build", "-q", "-t", `${repository}:r${n}`, dir)
    ids[`r${n}`] = await idOf(`${repository}:r${n}`)
    // Ages are read in whole seconds.
    await new Promise((r) => setTimeout(r, 1100))
  }
  await docker("run", "-d", "--name", app, "-v", `${volume}:/data`, `${repository}:r6`, "redis-server", "--appendonly", "yes")
}, { timeout: 180_000 })

after(async () => {
  if (skip) return
  await docker("rm", "-fv", app, `${name}-late`).catch(() => {})
  await docker("volume", "rm", volume).catch(() => {})
  for (const n of [1, 2, 3, 4, 5, 6, "built"]) await docker("image", "rm", `${repository}:${n === "built" ? n : `r${n}`}`).catch(() => {})
}, { timeout: 60_000 })

test("on a real Docker, the report finds our three old releases and leaves everything as it was", { skip }, async () => {
  const before = await imageIds()
  const items = classify(await takeSnapshot(), policy, clock())
  assert.deepEqual(items.filter((i: any) => i.action === "candidate").map((i: any) => i.id).sort(), [ids.r1, ids.r2, ids.r3].sort())
  assert.equal(items.find((i: any) => i.id === ids.r6).class, "active")
  assert.equal(items.find((i: any) => i.name === volume).class, "data in use")
  assert.equal((await clean({ dryRun: true })).removed.length, 3)
  assert.deepEqual(await imageIds(), before)
})

test("on a real Docker, a clean-up waits while a build runs, and the build finishes", { skip, timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "Dockerfile.slow"), `FROM ${repository}:r1\nRUN sleep 8 && cat /release > /copy\n`)
  const build = spawn("docker", ["build", "-q", "--no-cache", "-t", `${repository}:built`, "-f", join(dir, "Dockerfile.slow"), dir])
  const ended = new Promise((r) => build.on("exit", r))
  await new Promise((r) => setTimeout(r, 4000))
  const result = await clean()
  assert.deepEqual([result.stopped, result.removed], ["a build runs", []])
  assert.equal(await ended, 0)
  assert.match(await docker("run", "--rm", `${repository}:built`, "cat", "/copy"), new RegExp(`${name} 1`))
  // What was built from r1 is newer than all: r1 to r4 are now beyond the newest three, but only three are approved.
})

test("on a real Docker, the app serves and keeps its data while old releases go", { skip, timeout: 60_000 }, async () => {
  // r2 is taken by a stopped container after the list was approved: it must stay.
  await docker("create", "--name", `${name}-late`, `${repository}:r2`)
  await docker("exec", app, "redis-cli", "set", "order", "1001")
  const started = await docker("inspect", "-f", "{{.State.StartedAt}}", app)
  let answers = 0
  let failures = 0
  let going = true
  const customer = (async () => {
    for (; going; ) await docker("exec", app, "redis-cli", "incr", "visits").then(() => { answers++ }, () => { failures++ })
  })()
  const others = (await imageIds()).filter((id) => ![ids.r1, ids.r3].includes(id))
  const cache = (await takeSnapshot()).buildCache.map((b: any) => b.ID).sort()
  const result = await clean()
  await new Promise((r) => setTimeout(r, 500))
  going = false
  await customer
  assert.deepEqual(result.removed.sort(), [ids.r1, ids.r3].sort())
  assert.match(result.kept[0].why, new RegExp(`used by container ${name}-late \\(created\\)`))
  assert.deepEqual(await imageIds(), others, "only r1 and r3 are gone")
  assert.deepEqual((await takeSnapshot()).buildCache.map((b: any) => b.ID).sort(), cache, "the build cache is as it was")
  assert.equal(failures, 0)
  assert.ok(answers > 0)
  assert.equal(await docker("inspect", "-f", "{{.State.StartedAt}}", app), started, "the app was not restarted")
  await docker("restart", app)
  await new Promise((r) => setTimeout(r, 1000))
  assert.deepEqual([await docker("exec", app, "redis-cli", "get", "order"), await docker("exec", app, "redis-cli", "get", "visits")], ["1001", String(answers)])
})

test("on a real Docker, an image in use can't go even if our own check is skipped", { skip }, async () => {
  await assert.rejects(docker("image", "rm", ids.r6), /being used by|in use|must be forced/)
  assert.equal(await idOf(`${repository}:r6`), ids.r6)
})
