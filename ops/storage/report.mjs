// What fills a server's disk, whose it is, and what a clean-up WOULD remove. It removes nothing: it can only
// ask Docker questions (GET, and only the addresses in ASK below). docs/operations/STORAGE.md.
// It runs once and ends; its text and its last line (JSON, for comparing days) go to the log.
//
//   docker run --rm --network none \
//     -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD/ops/storage:/storage:ro" \
//     -v /var/lib/docker/containers:/logs:ro -e STORAGE_LOGS_DIR=/logs \
//     -e STORAGE_OWN_PROJECTS=<our Compose project names> node:24-bookworm-slim node /storage/report.mjs
//
// Docker's socket gives full control of the server to whatever holds it, so it is lent to this one short run,
// without a network, and never to a service that stays up.
import { readdir, readFile, stat, statfs } from "node:fs/promises"
import { request } from "node:http"
import { join } from "node:path"
import { classify } from "./classify.mjs"

// Docker changed the shape of these answers later, so ask every server in the older way.
const NEWEST_API = "1.44"
const ASK = { usage: "/system/df", containers: "/containers/json?all=1&size=1", services: "/services", info: "/info" }

function get(socketPath, path) {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, path, method: "GET", timeout: 120_000 }, (res) => {
      let body = ""
      res.setEncoding("utf8")
      res.on("data", (part) => { body += part })
      res.on("error", reject)
      res.on("end", () => {
        if (res.statusCode !== 200) return reject(new Error(`Docker answered ${res.statusCode} to ${path}`))
        try { resolve(JSON.parse(body)) } catch { reject(new Error(`Docker's answer to ${path} can't be read`)) }
      })
    })
    req.on("timeout", () => req.destroy(new Error(`Docker did not answer ${path}`)))
    req.on("error", reject)
    req.end()
  })
}

/** Everything the rules need, at one moment. Any part that can't be read fails the whole: a gap could look like "unused". */
export async function takeSnapshot(socketPath = "/var/run/docker.sock") {
  const { ApiVersion } = await get(socketPath, "/version")
  const [major, minor] = String(ApiVersion).split(".").map(Number)
  const version = major === 1 && minor < 44 ? ApiVersion : NEWEST_API
  const ask = (what) => get(socketPath, `/v${version}${ASK[what]}`)
  const info = await ask("info")
  const usage = await ask("usage")
  // Asked after the images, so an image that a new container has just taken is seen as used.
  const services = info.Swarm?.ControlAvailable ? await ask("services") : []
  const containers = await ask("containers")
  if (info.Swarm?.LocalNodeState === "active" && !info.Swarm.ControlAvailable) throw new Error("this server is a Swarm worker: it can't see which images the services use")
  for (const [what, list] of Object.entries({ images: usage.Images, containers, services })) if (!Array.isArray(list)) throw new Error(`Docker gave no list of ${what}`)
  return { images: usage.Images, volumes: usage.Volumes ?? [], buildCache: usage.BuildCache ?? [], containers, services, layersBytes: usage.LayersSize ?? 0 }
}

/** Container logs on disk, biggest first: Docker doesn't count them in its own figures. */
async function logSizes(dir, containers) {
  const sizes = []
  for (const id of await readdir(dir)) {
    const files = await readdir(join(dir, id)).catch(() => [])
    let bytes = 0
    for (const f of files) if (f.startsWith(`${id}-json.log`)) bytes += (await stat(join(dir, id, f)).catch(() => ({ size: 0 }))).size
    const c = containers.find((one) => one.Id === id)
    sizes.push({ name: c?.Names?.[0]?.replace(/^\//, "") ?? id.slice(0, 12), bytes })
  }
  return sizes.sort((a, b) => b.bytes - a.bytes)
}

const sum = (items) => items.reduce((total, i) => total + i.bytes, 0)
export const size = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`)

/** The figures of one run. `layersBytes` is what all images take together, shared parts counted once. */
export function summarise(items, { layersBytes, disk = null, logs = null, at }) {
  const of = (kind) => items.filter((i) => i.kind === kind)
  const candidates = items.filter((i) => i.action === "candidate")
  return {
    at: new Date(at).toISOString(),
    disk,
    images: { count: of("image").length, unused: of("image").filter((i) => i.class !== "active").length, bytes: layersBytes },
    containers: { count: of("container").length, running: of("container").filter((i) => i.class === "active").length, bytes: sum(of("container")) },
    volumes: { count: of("volume").length, unused: of("volume").filter((i) => i.class !== "data in use").length, bytes: sum(of("volume")) },
    buildCache: { count: of("build cache").length, reused: of("build cache").filter((i) => i.class === "valuable cache").length, bytes: sum(of("build cache")) },
    logs: logs && { bytes: sum(logs), biggest: logs.slice(0, 5) },
    wouldRemove: { count: candidates.length, bytes: sum(candidates) },
  }
}

export function asText(items, s) {
  const lines = [`Storage report ${s.at}. Nothing was removed.`]
  if (s.disk) lines.push(`Disk: ${size(s.disk.total - s.disk.free)} of ${size(s.disk.total)} used, ${size(s.disk.free)} free (${((s.disk.free / s.disk.total) * 100).toFixed(0)}%)`)
  lines.push(
    `Images: ${s.images.count}, ${size(s.images.bytes)} (${s.images.unused} not used by any container)`,
    `Containers: ${s.containers.running} running of ${s.containers.count}, ${size(s.containers.bytes)} written`,
    `Data volumes: ${s.volumes.count}, ${size(s.volumes.bytes)} (${s.volumes.unused} not used now; always kept)`,
    `Build cache: ${s.buildCache.count} parts, ${size(s.buildCache.bytes)} (${s.buildCache.reused} reused more than once)`,
  )
  if (s.logs) lines.push(`Container logs: ${size(s.logs.bytes)}; biggest: ${s.logs.biggest.map((l) => `${l.name} ${size(l.bytes)}`).join(", ") || "none"}`)
  const owners = new Map()
  for (const i of items.filter((one) => one.kind === "image" && one.class !== "active")) {
    const o = owners.get(i.owner) ?? { count: 0, bytes: 0 }
    owners.set(i.owner, { count: o.count + 1, bytes: o.bytes + i.bytes })
  }
  lines.push("", "Unused images by owner (at least this much; parts they share with each other are not counted):")
  for (const [name, o] of [...owners].sort((a, b) => b[1].bytes - a[1].bytes)) lines.push(`  ${name}: ${o.count}, ${size(o.bytes)}`)
  const candidates = items.filter((i) => i.action === "candidate")
  lines.push("", `A clean-up would remove ${candidates.length} of our images, at least ${size(s.wouldRemove.bytes)}:`)
  for (const i of candidates) lines.push(`  ${i.name}, ${new Date(i.createdAt).toISOString().slice(0, 10)}, ${size(i.bytes)}: ${i.reason}`)
  lines.push("", "Our images that stay:")
  for (const i of items.filter((one) => one.kind === "image" && one.owner === "ours" && one.action === "protected")) lines.push(`  ${i.name}: ${i.reason}`)
  return lines.join("\n")
}

const names = (text) => (text ?? "").split(",").map((n) => n.trim()).filter(Boolean)

async function main(env) {
  const policy = {
    ...JSON.parse(await readFile(new URL("./policy.json", import.meta.url), "utf8")),
    // Which names are ours differs per server and is not for a public repository. Empty: nothing is ours.
    ownProjects: names(env.STORAGE_OWN_PROJECTS),
    ownRepositories: names(env.STORAGE_OWN_REPOSITORIES),
  }
  const snapshot = await takeSnapshot(env.STORAGE_DOCKER_SOCKET || undefined)
  const at = Date.now()
  const items = classify(snapshot, policy, at)
  // Inside a container this is the server's own disk, where Docker keeps the container's files.
  const fs = await statfs(env.STORAGE_LOGS_DIR || "/")
  const logs = env.STORAGE_LOGS_DIR ? await logSizes(env.STORAGE_LOGS_DIR, snapshot.containers) : null
  const summary = summarise(items, { layersBytes: snapshot.layersBytes, disk: { total: fs.blocks * fs.bsize, free: fs.bavail * fs.bsize }, logs, at })
  console.log(asText(items, summary))
  console.log(`\nstorage-report ${JSON.stringify(summary)}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.env).catch((e) => {
    console.error(`storage report failed: ${e.message}`)
    process.exit(1)
  })
}
