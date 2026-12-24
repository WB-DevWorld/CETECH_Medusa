import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
// @ts-ignore: plain JavaScript, run on the servers without a build
import { checkPolicy, classify, repositoryOf } from "../ops/storage/classify.mjs"
// @ts-ignore
import { asText, summarise, takeSnapshot } from "../ops/storage/report.mjs"
// @ts-ignore
import { runCleanup } from "../ops/storage/gate.mjs"

// The eight points the owner asked to see proved before any clean-up exists (24 Dec 2026). The same
// points against a real Docker: test/storage-docker.test.ts.

const NOW = Date.parse("2026-12-24T12:00:00Z")
const daysAgo = (n: number) => Math.round((NOW - n * 86_400_000) / 1000)
const policy = { ...JSON.parse(readFileSync("ops/storage/policy.json", "utf8")), ownProjects: ["ours-staging"], ownRepositories: ["registry.example.test/ours"] }
const compose = (project: string, service = "medusa") => ({ "com.docker.compose.project": project, "com.docker.compose.service": service })
const image = (id: string, days: number, over = {}) => ({ Id: `sha256:${id}`, RepoTags: [], RepoDigests: [], Labels: compose("ours-staging"), Created: daysAgo(days), Size: 750e6, SharedSize: 250e6, ...over })
const container = (id: string, imageId: string, over = {}) => ({ Id: id, Names: [`/${id}`], ImageID: `sha256:${imageId}`, Image: `sha256:${imageId}`, State: "running", Labels: compose("ours-staging"), Mounts: [], Created: daysAgo(1), ...over })
/** Six of our releases, r1 the oldest; r6 runs. */
const server = (over = {}) => ({
  images: [1, 2, 3, 4, 5, 6].map((n) => image(`r${n}`, 20 - n)), containers: [container("medusa", "r6")], services: [] as any[], volumes: [] as any[], buildCache: [] as any[], layersBytes: 3e9, ...over,
})
const find = (snapshot: any, id: string, p: any = policy) => classify(snapshot, p, NOW).find((i: any) => i.id === id || i.id === `sha256:${id}`)
const candidates = (snapshot: any, p: any = policy) => classify(snapshot, p, NOW).filter((i: any) => i.action === "candidate").map((i: any) => i.id.replace("sha256:", ""))

/** A pretend server for the gate: removing an image takes it out of the next snapshot. */
function run(over: any = {}) {
  const state = over.state ?? server()
  const log: any[] = []
  const removed: string[] = []
  const lockPath = over.lockPath ?? join(mkdtempSync(join(tmpdir(), "storage-")), "lock")
  const options = {
    approval: { by: "the owner", ids: ["sha256:r1", "sha256:r2", "sha256:r3"], until: NOW + 3_600_000 }, policy, lockPath, dryRun: false, clock: () => NOW,
    snapshot: async () => state, busy: async () => null, audit: async (e: any) => { log.push(e) },
    remove: async (id: string) => { removed.push(id); state.images = state.images.filter((i: any) => i.Id !== id) },
    ...over,
  }
  return { log, removed, state, lockPath, done: runCleanup(options) }
}

test("only our old, unused releases beyond the three newest are candidates", () => assert.deepEqual(candidates(server()), ["r1", "r2", "r3"]))

test("1. an image that any container or service uses is never a candidate, running or stopped", () => {
  for (const State of ["running", "exited", "created", "paused", "restarting"]) {
    assert.deepEqual(candidates(server({ containers: [container("old", "r1", { State })] })), ["r2", "r3"], State)
  }
  const release = (n: number) => image(`p${n}`, 20 - n, { Labels: null, RepoTags: [`registry.example.test/ours:${n}`], RepoDigests: [`registry.example.test/ours@sha256:d${n}`] })
  const spec = (Image: string) => ({ Name: "shop", TaskTemplate: { ContainerSpec: { Image } } })
  const s = server({ images: [1, 2, 3, 4, 5, 6].map(release), containers: [], services: [{ Spec: spec("registry.example.test/ours:1@sha256:d1"), PreviousSpec: spec("registry.example.test/ours@sha256:d2") }] })
  assert.deepEqual(candidates(s), ["p3"])
  assert.match(find(s, "p2").reason, /the way back of service shop/)
})

test("2. volumes and containers are never candidates, whoever owns them and however unused they look", () => {
  const s = server({
    volumes: [{ Name: "ours-staging_medusa_postgres", Labels: compose("ours-staging") }, { Name: "0a1b2c", Labels: null, UsageData: { RefCount: 0, Size: 1e9 } }],
    containers: [container("medusa", "r6", { Mounts: [{ Type: "volume", Name: "ours-staging_medusa_postgres" }] }), container("done", "r6", { State: "exited" })],
  })
  for (const i of classify(s, policy, NOW).filter((one: any) => one.kind !== "image")) assert.equal(i.action, "protected", i.name)
  assert.equal(find(s, "ours-staging_medusa_postgres").class, "data in use")
  assert.equal(find(s, "0a1b2c").class, "data, not in use")
})

test("2. the gate refuses a volume or container even when somebody approved it", async () => {
  const state = server({ volumes: [{ Name: "ours-staging_medusa_postgres", Labels: compose("ours-staging") }] })
  const r = run({ state, approval: { by: "the owner", ids: ["ours-staging_medusa_postgres", "medusa"], until: NOW + 1 } })
  assert.equal((await r.done).kept.length, 2)
  assert.deepEqual(r.removed, [])
})

test("3. a build or a release that runs stops the clean-up, also in the middle", async () => {
  let asked = 0
  const r = run({ busy: async () => (++asked > 1 ? "a release runs" : null) })
  assert.deepEqual(await r.done, { removed: ["sha256:r1"], kept: [], stopped: "a release runs" })
  assert.deepEqual(r.removed, ["sha256:r1"])
  const build = run({ state: server({ buildCache: [{ ID: "c", Type: "regular", InUse: true, Size: 1, UsageCount: 1 }] }) })
  assert.equal((await build.done).stopped, "a build runs")
  assert.deepEqual(build.removed, [])
})

test("3. the three newest releases, young ones, named ones and pinned ones stay", () => {
  assert.deepEqual(candidates(server({ images: [1, 2, 3, 4, 5, 6].map((n) => image(`r${n}`, n / 3)), containers: [] })), [], "two days old at most")
  const images = server().images
  images[0] = image("r1", 19, { RepoTags: ["ours-staging-medusa:latest"] })
  images[1] = image("r2", 18, { Labels: { ...compose("ours-staging"), "cetech.storage.keep": "" } })
  assert.deepEqual(candidates(server({ images })), ["r3"])
  // Each app of a project keeps its own three.
  const web = [1, 2, 3].map((n) => image(`w${n}`, 40 + n, { Labels: compose("ours-staging", "web") }))
  assert.deepEqual(candidates(server({ images: [...server().images, ...web] })), ["r1", "r2", "r3"])
})

test("4. build cache is never picked from, and its reuse is reported", () => {
  const buildCache = [
    { ID: "a", Type: "regular", Description: "pnpm install", InUse: false, Shared: false, Size: 591e6, UsageCount: 9, CreatedAt: "2026-12-01T00:00:00Z" },
    { ID: "b", Type: "regular", Description: "copy", InUse: false, Shared: false, Size: 1e6, UsageCount: 1, CreatedAt: "2026-01-01T00:00:00Z" },
    { ID: "c", Type: "regular", Description: "now", InUse: true, Shared: false, Size: 1e6, UsageCount: 1, CreatedAt: "2026-12-24T00:00:00Z" },
  ]
  const s = server({ buildCache })
  assert.deepEqual(["a", "b", "c"].map((id) => [find(s, id).class, find(s, id).action]), [["valuable cache", "protected"], ["cache", "protected"], ["active", "protected"]])
})

test("5 and 6. what belongs to another team, or to nobody known, is never a candidate", () => {
  const theirs = [1, 2, 3, 4, 5].map((n) => image(`t${n}`, 100 + n, { Labels: compose("other-team") }))
  const unknown = [1, 2, 3, 4, 5].map((n) => image(`u${n}`, 100 + n, { Labels: null }))
  // Names that only look like ours: a longer project, and one of our releases that also has another's name.
  const lookalike = [1, 2, 3, 4, 5].map((n) => image(`l${n}`, 100 + n, { Labels: compose("ours-staging-2") }))
  const shared = [1, 2, 3, 4, 5].map((n) => image(`s${n}`, 100 + n, { Labels: null, RepoTags: [`registry.example.test/ours:${n}`, `registry.example.test/theirs:${n}`] }))
  const s = server({ images: [...theirs, ...unknown, ...lookalike, ...shared], containers: [] })
  assert.deepEqual(candidates(s), [])
  assert.equal(find(s, "t1").reason, "belongs to other-team: only that team can say")
  // With no names set, as in the repository, nothing at all is ours.
  assert.deepEqual(candidates(server(), JSON.parse(readFileSync("ops/storage/policy.json", "utf8"))), [])
})

test("6. nothing goes without an approval that names it and is still valid", async () => {
  for (const approval of [undefined, { by: "", ids: ["sha256:r1"], until: NOW + 1 }, { by: "the owner", ids: ["sha256:r1"], until: NOW }, { by: "the owner", ids: ["sha256:r1"] }]) {
    const r = run({ approval })
    assert.deepEqual((await r.done).removed, [])
    assert.deepEqual(r.removed, [])
  }
  const r = run({ approval: { by: "the owner", ids: ["sha256:r2"], until: NOW + 1 } })
  await r.done
  assert.deepEqual(r.removed, ["sha256:r2"])
})

test("6. a policy that loosens the rules is refused", () => {
  for (const bad of [{ graceHours: 1 }, { keepNewest: 1 }, { neverRemoveLabel: "" }, { ownProjects: ["*"] }, { ownProjects: ["ours-.*"] }, { ownProjects: [""] }, { ownRepositories: ["registry.example.test/*"] }]) {
    assert.throws(() => checkPolicy({ ...policy, ...bad }), /storage policy/, JSON.stringify(bad))
  }
})

test("7. an image that a container takes after the list was made is kept", async () => {
  const state = server()
  let looks = 0
  const r = run({ state, snapshot: async () => { if (++looks === 2) state.containers.push(container("rolled-back", "r2")); return state } })
  const result = await r.done
  assert.deepEqual(r.removed, ["sha256:r1", "sha256:r3"])
  assert.match(result.kept[0].why, /used by container rolled-back/)
})

test("7. Docker's own refusal in the last moment is respected and written down", async () => {
  const r = run({ remove: async () => { throw new Error("image is being used by running container") } })
  const result = await r.done
  assert.deepEqual([result.removed.length, result.kept.length], [0, 3])
  assert.match(r.log.at(-1).why, /Docker refused/)
})

test("7. two clean-ups can't run together, and a crashed one blocks the next until somebody looks", async () => {
  let finish = () => {}
  const first = run({ busy: () => new Promise((resolve) => { finish = () => resolve(null) }) })
  await new Promise((r) => setTimeout(r, 50))
  const second = run({ lockPath: first.lockPath })
  await assert.rejects(second.done, /another clean-up runs/)
  assert.deepEqual(second.removed, [])
  const timer = setInterval(() => finish(), 5)
  await first.done
  clearInterval(timer)
  assert.equal((await run({ lockPath: first.lockPath }).done).removed.length, 3, "the lock is given back")
  writeFileSync(first.lockPath, "left by a crash")
  await assert.rejects(run({ lockPath: first.lockPath }).done, /stopped half-way/)
})

test("8. it is a dry run unless switched off by name", async () => {
  const r = run({ dryRun: undefined })
  assert.equal((await r.done).removed.length, 3)
  assert.deepEqual(r.removed, [])
  assert.ok(r.log.every((e) => e.dryRun && e.step === "would remove"))
})

test("8. every removal is written down before and after, and nothing goes if that fails", async () => {
  const r = run()
  await r.done
  assert.deepEqual(r.log.map((e) => e.step), ["removing", "removed", "removing", "removed", "removing", "removed"])
  assert.ok(r.log.every((e) => e.by === "the owner" && e.at && e.id))
  const broken = run({ audit: async () => { throw new Error("disk full") } })
  await assert.rejects(broken.done, /disk full/)
  assert.deepEqual(broken.removed, [])
})

test("8. it can be stopped between two removals, and does no more than its limit", async () => {
  const stop = new AbortController()
  const state = server()
  const r = run({ state, signal: stop.signal, remove: async (id: string) => { state.images = state.images.filter((i: any) => i.Id !== id); stop.abort() } })
  const result = await r.done
  assert.deepEqual([result.removed, result.stopped], [["sha256:r1"], "asked to stop"])
  assert.equal(r.log.at(-1).step, "stopped")
  assert.deepEqual(state.images.map((i: any) => i.Id), ["sha256:r2", "sha256:r3", "sha256:r4", "sha256:r5", "sha256:r6"])
  assert.equal((await run({ most: 2 }).done).removed.length, 2)
})

test("the report only asks: it sends nothing but GET, to five fixed addresses", async () => {
  const asked: string[] = []
  const answers: Record<string, unknown> = {
    "/version": { ApiVersion: "1.52" }, "/v1.44/info": { Swarm: { LocalNodeState: "active", ControlAvailable: true } },
    "/v1.44/system/df": { Images: server().images, Volumes: null, BuildCache: [], LayersSize: 3e9 }, "/v1.44/services": [], "/v1.44/containers/json?all=1&size=1": server().containers,
  }
  const socket = join(mkdtempSync(join(tmpdir(), "docker-")), "s")
  const docker = createServer((req, res) => { asked.push(`${req.method} ${req.url}`); const a = answers[req.url!]; res.statusCode = a ? 200 : 404; res.end(JSON.stringify(a ?? {})) })
  await new Promise<void>((r) => docker.listen(socket, r))
  try {
    const snapshot = await takeSnapshot(socket)
    assert.deepEqual(asked, Object.keys(answers).map((path) => `GET ${path}`).sort((a, b) => asked.indexOf(a) - asked.indexOf(b)))
    const items = classify(snapshot, policy, NOW)
    const summary = summarise(items, { layersBytes: snapshot.layersBytes, at: NOW })
    assert.deepEqual(summary.wouldRemove, { count: 3, bytes: 1.5e9 })
    assert.match(asText(items, summary), /Nothing was removed[\s\S]*would remove 3 of our images, at least 1\.5 GB/)
    // A part that can't be read fails the report: a gap could look like "unused".
    delete answers["/v1.44/services"]
    await assert.rejects(takeSnapshot(socket), /404 to \/v1\.44\/services/)
  } finally {
    docker.close()
  }
})

test("nothing in the repository gives the gate a way to remove, and the report can't write", () => {
  for (const file of readdirSync("ops/storage").filter((f) => f.endsWith(".mjs"))) {
    const code = readFileSync(`ops/storage/${file}`, "utf8").replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")
    assert.doesNotMatch(code, /child_process|DELETE|POST|\bprune\b/, file)
  }
  assert.doesNotMatch(readFileSync("ops/storage/report.mjs", "utf8"), /gate\.mjs/)
})

test("a repository is read from a name with a port, a tag or a digest", () => {
  assert.deepEqual(["a:1", "host:5000/a", "host:5000/a:1", "host/a@sha256:ff", "host/a:1@sha256:ff"].map(repositoryOf), ["a", "host:5000/a", "host:5000/a", "host/a", "host/a"])
})
