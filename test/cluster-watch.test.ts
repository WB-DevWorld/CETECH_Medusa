import assert from "node:assert/strict"
import { test } from "node:test"
// @ts-ignore: plain JavaScript, run on the servers without a build
import { problems } from "../ops/cluster/watch.mjs"

const up = { vote: true, database: true, Redis: true, shop: true, worker: true, https: true }
const down = Object.fromEntries(Object.keys(up).map((k) => [k, false]))
const seen = (over = {}) => ({
  me: "node1",
  servers: [1, 2, 3].map((n) => ({ name: `node${n}`, parts: up })),
  members: [
    { name: "node1", role: "leader", state: "running" },
    { name: "node2", role: "quorum_standby", state: "streaming", lag: 0 },
    { name: "node3", role: "quorum_standby", state: "streaming", lag: 0 },
  ],
  diskFree: 60, diskMin: 20, backupAge: 1, backupMax: 8,
  ...over,
})

test("nothing is reported while all three servers are well", () => assert.deepEqual(problems(seen()), {}))

test("a lost server is one message, a lost part names the part", () => {
  assert.deepEqual(Object.keys(problems(seen({ servers: [{ name: "node1", parts: up }, { name: "node2", parts: down }, { name: "node3", parts: { ...up, worker: false } }] }))), ["node2", "node3 worker"])
})

test("no main database, and no second copy confirming saves, are reported", () => {
  const f = problems(seen({ members: [{ name: "node2", role: "replica", state: "streaming", lag: 0 }, { name: "node3", role: "replica", state: "stopped" }] }))
  assert.ok(f["Main database"] && f["Safe copy"] && f["node3 database copy"])
  assert.equal(problems(seen({ members: [] }))["Main database"] !== undefined, true)
})

test("a copy that falls behind, a full disk and a missing dump are reported", () => {
  const f = problems(seen({ members: [{ name: "node1", role: "leader", state: "running" }, { name: "node2", role: "quorum_standby", state: "streaming", lag: 200 * 1048576 }], diskFree: 10, backupAge: Infinity }))
  assert.deepEqual(Object.keys(f), ["node2 database copy", "node1 disk", "node1 backup"])
})
