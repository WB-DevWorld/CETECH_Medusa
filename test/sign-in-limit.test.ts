import { test } from "node:test"
import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import { attemptOf, type Counts, KNOWN_MS, MemoryCounts, placeOf, RESET, SIGN_IN, signInGuard, WINDOW_MS } from "../src/lib/sign-in-limit.ts"

const T0 = Date.parse("2026-12-25T10:00:00Z")
const RIGHT = "right"

/** A server with one staff account: 401 for a wrong password, as Medusa answers. */
function server(stores?: Counts[]) {
  const clock = { now: T0 }
  const guard = signInGuard(stores ?? [new MemoryCounts(() => clock.now)])
  const ask = async (over: { email?: string; password?: string; ip?: string; path?: string; provider?: string; status?: number; body?: unknown } = {}) => {
    const headers: Record<string, string> = {}
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200, message: "",
      setHeader(name: string, value: string) { headers[name] = value },
      status(code: number) { res.statusCode = code; return res },
      json(body: { message: string }) { res.message = body.message; return res },
    })
    const req = { method: "POST", path: over.path ?? "/", ip: over.ip ?? "192.0.2.1", params: { actor_type: "user", auth_provider: over.provider ?? "emailpass" }, body: over.body ?? { email: over.email ?? "staff@example.test", password: over.password ?? "wrong" } }
    await guard(req as never, res as never, (() => {
      res.statusCode = over.status ?? (over.password === RIGHT ? 200 : 401)
      res.emit("finish")
    }) as never)
    await new Promise(setImmediate)
    return { status: res.statusCode, headers, message: res.message }
  }
  const wrong = async (times: number, over: Parameters<typeof ask>[0] = {}) => { for (let i = 0; i < times; i++) await ask(over) }
  return { ask, wrong, clock }
}

test("sign-in: the eleventh wrong password in 15 minutes is refused, also when it is the right one, and then it is open again", async () => {
  const { ask, wrong, clock } = server()
  for (let i = 0; i < SIGN_IN.pair; i++) assert.equal((await ask()).status, 401)
  clock.now += 5 * 60_000
  const refused = await ask({ password: RIGHT })
  assert.equal(refused.status, 429)
  assert.equal(refused.headers["Retry-After"], "600")
  assert.equal(refused.message, "Too many attempts. Wait 10 minutes, then try again.")
  await wrong(20)
  clock.now = T0 + WINDOW_MS
  assert.equal((await ask({ password: RIGHT })).status, 200, "attempts that were refused do not make the wait longer")
})

test("sign-in: right passwords never use up the limit, and start the count again", async () => {
  const { ask, wrong } = server()
  for (let i = 0; i < SIGN_IN.address + 5; i++) assert.equal((await ask({ password: RIGHT })).status, 200)
  await wrong(SIGN_IN.pair - 1)
  assert.equal((await ask({ password: RIGHT })).status, 200)
  await wrong(SIGN_IN.pair - 1)
  assert.equal((await ask({ password: RIGHT })).status, 200)
})

test("sign-in: a stranger's wrong passwords do not keep the staff member out", async () => {
  const { ask, wrong } = server()
  await wrong(30, { ip: "198.51.100.7" })
  assert.equal((await ask({ ip: "198.51.100.7", password: RIGHT })).status, 429)
  assert.equal((await ask({ password: RIGHT })).status, 200)
})

test("sign-in: with strangers at many addresses, the account's usual address stays open and a new one waits", async () => {
  const { ask, wrong, clock } = server()
  await ask({ password: RIGHT })
  for (let i = 0; i < 10; i++) await wrong(10, { ip: `198.51.100.${i}` })
  assert.equal((await ask({ ip: "203.0.113.9", password: RIGHT })).status, 429, "the account's own limit")
  assert.equal((await ask({ password: RIGHT })).status, 200, "known address")
  assert.equal((await ask({ email: "other@example.test", ip: "203.0.113.9", password: RIGHT })).status, 200, "another account")
  clock.now += KNOWN_MS + 1
  for (let i = 0; i < 10; i++) await wrong(10, { ip: `198.51.100.${i}` })
  assert.equal((await ask({ password: RIGHT })).status, 429, "after 30 days without signing in there, the address is new again")
})

test("sign-in: one address cannot try many accounts", async () => {
  const { ask } = server()
  let tried = 0
  while ((await ask({ email: `person${tried}@example.test` })).status === 401) tried++
  assert.equal(tried, SIGN_IN.address)
})

test("sign-in: many attempts at the same moment do not pass together", async () => {
  const { ask } = server()
  const all = await Promise.all(Array.from({ length: 50 }, () => ask()))
  assert.equal(all.filter((a) => a.status === 401).length, SIGN_IN.pair)
})

test("sign-in: how the email is written makes no difference", async () => {
  const { ask, wrong } = server()
  await wrong(5)
  await wrong(5, { email: " STAFF@example.test " })
  assert.equal((await ask()).status, 429)
})

test("password reset: every request counts, apart from sign-in, which stays open", async () => {
  const { ask, wrong } = server()
  const reset = { path: "/Reset-Password/", status: 201, body: { identifier: "staff@example.test" } }
  for (let i = 0; i < RESET.pair; i++) assert.equal((await ask(reset)).status, 201)
  assert.equal((await ask(reset)).status, 429)
  assert.equal((await ask({ password: RIGHT })).status, 200)
  await wrong(SIGN_IN.pair)
  assert.equal((await ask({ path: "/update", status: 200, body: { password: "new" } })).status, 200, "a new password can still be set")
})

test("customers' sign-in through a shop is never counted", async () => {
  const { ask } = server()
  for (let i = 0; i < 300; i++) assert.equal((await ask({ provider: "shop", body: { note: "x" } })).status, 401)
})

test("when the shared counts do not answer, signing in works and this server counts for itself", async () => {
  const gone = async () => { throw new Error("no Redis") }
  const { ask, wrong } = server([{ take: gone, giveBack: gone, welcome: gone, knows: gone }, new MemoryCounts()])
  assert.equal((await ask({ password: RIGHT })).status, 200)
  await wrong(SIGN_IN.pair)
  assert.equal((await ask()).status, 429)
})

test("a place is an IPv4 address or the first half of an IPv6 one; nothing readable is stored", () => {
  assert.equal(placeOf("::ffff:192.0.2.1"), "192.0.2.1")
  assert.equal(placeOf("2001:db8:0:1:aaaa::1"), placeOf("2001:0db8:0000:0001:bbbb:cccc:dddd:eeee"))
  assert.notEqual(placeOf("2001:db8:0:1::1"), placeOf("2001:db8:0:2::1"))
  assert.equal(placeOf("::1"), "0:0:0:0::/64")
  assert.equal(placeOf(undefined), "unknown")
  const { limits, known } = attemptOf("/", { email: "staff@example.test" }, "192.0.2.1")
  assert.equal(limits.length, 3)
  assert.doesNotMatch(JSON.stringify([limits, known]), /staff|example|192\.0/)
  assert.equal(attemptOf("/", { email: ["a"] }, "192.0.2.1").limits.length, 1)
})

test("the server's own counts stay small", async () => {
  const counts = new MemoryCounts(() => T0, 100)
  for (let i = 0; i < 1000; i++) await counts.take([{ key: `k${i}`, most: 1 }], WINDOW_MS)
  assert.equal(await counts.take([{ key: "k999", most: 1 }], WINDOW_MS), WINDOW_MS)
  assert.equal(await counts.take([{ key: "k0", most: 1 }], WINDOW_MS), 0)
})
