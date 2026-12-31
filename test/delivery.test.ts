import { test } from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
// @ts-ignore: plain JavaScript run by the workflows
import { approvedBy, approvers, ownerFiles, readPatterns } from "../scripts/owner-gate.mjs"
// @ts-ignore
import { checkShop, plain, waitForCommit } from "../scripts/check-live.mjs"
// @ts-ignore
import { daysLeft, healthProblem } from "../ops/monitor.mjs"

const patterns = readPatterns(readFileSync(".github/owner-paths", "utf8"))
const f = (filename: string, previous_filename?: string) => ({ filename, previous_filename })

test("owner gate: money, access, dependencies, checks and servers wait; docs, tests and admin pages do not", () => {
  for (const name of ["src/modules/matlao-paystack/service.ts", "src/lib/bridge-access.ts", "src/lib/paystack-reconcile.ts", "src/api/middlewares.ts", "package.json", "pnpm-lock.yaml", ".github/workflows/commerce.yml", ".github/owner-paths", "ops/compose.production.yml", "Dockerfile", "scripts/owner-gate.mjs"]) {
    assert.deepEqual(ownerFiles([f(name)], patterns), [name])
  }
  assert.deepEqual(ownerFiles([f("docs/MEDUSA.md"), f("test/launch.test.ts"), f("src/admin/routes/x/page.tsx"), f("src/lib/alerts.ts")], patterns), [])
})

test("owner gate: every path it names exists, so a rename cannot quietly open it", () => {
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" }).split("\n").filter((n) => existsSync(n))
  for (const p of patterns) assert.ok(files.some((n) => n.startsWith(p)), `${p} matches no file`)
})

test("owner gate: moving a guarded file out still waits", () => {
  assert.deepEqual(ownerFiles([f("docs/old.ts", "src/lib/ghana-tax.ts")], patterns), ["src/lib/ghana-tax.ts"])
})

test("owner gate: only an administrator's approval of the exact commit counts", async () => {
  const sha = "a".repeat(40)
  const c = (body: string, login = "owner") => ({ user: { login }, body })
  assert.deepEqual(approvers([c(`Yes, see the thread.\r\nApproved-SHA: ${sha}\r\n`)], sha), ["owner"])
  assert.deepEqual(approvers([c(`Approved-SHA: ${"b".repeat(40)}`), c(`> Approved-SHA: ${sha}`), c(`Approved-SHA: ${sha.slice(0, 12)}`)], sha), [])
  const rights: Record<string, string> = { owner: "admin", dev: "write", stranger: "read" }
  const may = async (login: string) => rights[login] ?? "none"
  assert.equal(await approvedBy(["owner"], may), "owner")
  assert.equal(await approvedBy(["stranger", "owner"], may), "owner")
  assert.equal(await approvedBy(["dev", "stranger", "nobody"], may), null)
  assert.equal(await approvedBy([], may), null)
  await assert.rejects(approvedBy(["owner"], async () => { throw new Error("GitHub answered 500") }))
})

test("staging branch: a release drops .github and names its commit; a rollback only moves forward", () => {
  const script = resolve("ops/release-staging.sh")
  const dir = mkdtempSync(join(tmpdir(), "release-"))
  const work = join(dir, "work")
  const git = (...args: string[]) => execFileSync("git", args, { cwd: work, encoding: "utf8" }).trim()
  execFileSync("git", ["init", "-q", "--bare", join(dir, "remote.git")])
  execFileSync("git", ["init", "-q", "-b", "main", work])
  git("config", "user.name", "t"); git("config", "user.email", "t@example.test"); git("remote", "add", "origin", join(dir, "remote.git"))
  const commit = (text: string) => {
    mkdirSync(join(work, ".github"), { recursive: true })
    writeFileSync(join(work, ".github/ci.yml"), text); writeFileSync(join(work, "app.txt"), text)
    git("add", "."); git("commit", "-qm", text)
    return git("rev-parse", "HEAD")
  }
  const run = (...args: string[]) => execFileSync(script, args, { cwd: work, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
  const one = commit("one")
  const first = run("publish", one)
  const two = commit("two")
  const second = run("publish", two)
  assert.equal(git("show", `${second}:app.txt`), "two")
  assert.equal(git("show", `${second}:RELEASE`), two)
  assert.doesNotMatch(git("ls-tree", "-r", "--name-only", second), /\.github/)
  assert.equal(git("rev-parse", `${second}^`), first)
  const back = run("restore", first)
  assert.equal(git("ls-remote", "origin", "refs/heads/staging").split("\t")[0], back)
  assert.equal(git("rev-parse", `${back}^`), second)
  assert.equal(git("rev-parse", `${back}^{tree}`), git("rev-parse", `${first}^{tree}`))
  assert.equal(git("status", "--porcelain"), "")
  assert.throws(() => run("restore", one), /not a staging release/)
})

test("staging branch: with an image, staging downloads it instead of building; a rollback names the old one", () => {
  const script = resolve("ops/release-staging.sh")
  const dir = mkdtempSync(join(tmpdir(), "release-image-"))
  const work = join(dir, "work")
  const git = (...args: string[]) => execFileSync("git", args, { cwd: work, encoding: "utf8" }).trim()
  execFileSync("git", ["init", "-q", "--bare", join(dir, "remote.git")])
  execFileSync("git", ["init", "-q", "-b", "main", work])
  git("config", "user.name", "t"); git("config", "user.email", "t@example.test"); git("remote", "add", "origin", join(dir, "remote.git"))
  const file = "ops/compose.dokploy.yml"
  const real = readFileSync(file, "utf8")
  mkdirSync(join(work, "ops")); writeFileSync(join(work, file), real)
  git("add", "."); git("commit", "-qm", "one")
  const run = (image: string, ...args: string[]) => execFileSync(script, args, { cwd: work, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, IMAGE: image } }).trim()
  const show = (commit: string) => execFileSync("git", ["show", `${commit}:${file}`], { cwd: work, encoding: "utf8" })
  const image = (c: string) => `ghcr.io/example/shop@sha256:${c.repeat(64)}`
  const first = run(image("a"), "publish", "HEAD")
  assert.equal(show(first), real.replace(/    build:\n.*\n.*\n/, `    image: ${image("a")}\n`))
  assert.doesNotMatch(show(first), /build:/)
  const second = run(image("b"), "publish", "HEAD")
  assert.match(show(second), /@sha256:b{64}\n/)
  assert.equal(show(run("", "restore", first)), show(first))
  assert.equal(show(run("", "publish", "HEAD")), real)
  for (const bad of ["ghcr.io/example/shop:latest", "x@sha256:12", `${image("a")}\n    privileged: true`]) assert.throws(() => run(bad, "publish", "HEAD"), /not an image with a digest/)
})

const answer = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })
const shop = (over: Record<string, unknown> = {}) => async (url: string, init?: { method?: string }) => {
  const path = new URL(url).pathname
  const cart = { id: "cart_1", total: path.endsWith("/shipping-methods") ? 150 : 120 }
  const routes: Record<string, unknown> = {
    "/health": "OK",
    "/store/regions": { regions: [{ id: "reg_1", currency_code: "ghs" }] },
    "/store/payment-providers": { payment_providers: [{ id: "pp_matlao-paystack_paystack" }] },
    "/store/products": { products: [{ variants: [{ id: "v0", manage_inventory: true, inventory_quantity: 0, calculated_price: { calculated_amount: 9 } }, { id: "v1", manage_inventory: true, inventory_quantity: 4, calculated_price: { calculated_amount: 120 } }] }] },
    "/store/shipping-options": { shipping_options: [{ id: "so_1", amount: 30 }] },
    ...over,
  }
  if (path in routes) return answer(routes[path])
  if (path.startsWith("/store/carts") && init?.method === "POST") return answer({ cart })
  return answer("no", 404)
}
const live = (over?: Record<string, unknown>) => checkShop({ base: "https://shop.example", pk: "pk", fetchFn: shop(over), log: () => {} })

test("live check: passes on a working shop; an empty shelf is a warning, a missing Paystack a failure", async () => {
  assert.deepEqual(await live(), { basket: true })
  assert.deepEqual(await live({ "/store/products": { products: [] } }), { basket: false })
  await assert.rejects(live({ "/store/payment-providers": { payment_providers: [] } }), /Paystack is offered/)
  await assert.rejects(live({ "/store/shipping-options": { shipping_options: [{ id: "so_1", amount: 40 }] } }), /total with delivery/)
})

test("live check: waits for the new version, gives up on the old one, and never prints an address", async () => {
  const seen = ["old", "old", "new"]
  let now = 0
  const wait = (commit: string, answers: string[]) => waitForCommit({ base: "https://shop.example", commit, minutes: 2, fetchFn: async () => answer({ commit: answers.length > 1 ? answers.shift() : answers[0] }), sleep: async (ms: number) => { now += ms }, now: () => now })
  await wait("new", seen)
  await assert.rejects(wait("newer", ["old"]), /last seen: old/)
  assert.equal(plain(new Error("getaddrinfo https://secret.example.com/x failed")), "getaddrinfo <server>/x failed")
})

test("monitor: one slow restart is not an outage; three failures are", async () => {
  let calls = 0
  const sleep = async () => {}
  assert.equal(await healthProblem("https://x.example", { sleep, fetchFn: async () => answer("", ++calls < 3 ? 502 : 200) }), null)
  assert.equal(await healthProblem("https://x.example", { sleep, fetchFn: async () => answer("", 502) }), "answered 502")
  assert.equal(daysLeft("Jan 31 00:00:00 2027 GMT", Date.parse("2027-01-10T12:00:00Z")), 20)
})
