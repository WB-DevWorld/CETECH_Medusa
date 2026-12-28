import { test } from "node:test"
import assert from "node:assert/strict"
import { createServer, request as httpRequest } from "node:http"
import type { AddressInfo } from "node:net"
import { changeOf, keptSince, madeId, recordStaffChange } from "../src/lib/staff-changes.ts"

const PRODUCT = "prod_01MANDCS7KAP4F0ECM5DX4VH1W"
const facts = { method: "POST", status: 200, auth: { actor_id: "user_1", actor_type: "user" }, route: "/admin/products/:id", params: { id: PRODUCT }, made: null }

test("staff changes: who, which kind of address, which items", () => {
  assert.deepEqual(changeOf(facts), { actor_id: "user_1", actor_type: "user", method: "POST", route: "/admin/products/:id", object_id: PRODUCT, status: 200 })
  assert.equal(changeOf({ ...facts, params: { id: "order_1", fulfillment_id: "ful_2" } })?.object_id, "order_1 ful_2")
  assert.equal(changeOf({ ...facts, params: {}, made: PRODUCT })?.object_id, PRODUCT)
  assert.equal(changeOf({ ...facts, params: { id: "a name with spaces" } })?.object_id, null)
})

test("staff changes: reading, refused requests and nobody are not recorded", () => {
  for (const over of [{ method: "GET" }, { method: "HEAD" }, { status: 400 }, { status: 500 }, { auth: undefined }, { route: undefined }]) assert.equal(changeOf({ ...facts, ...over }), null)
})

test("staff changes: only the id is taken from an answer", () => {
  assert.equal(madeId({ product: { id: PRODUCT, title: "x" } }), PRODUCT)
  assert.equal(madeId({ api_key: { id: "not an id", token: "secret" } }), null)
  for (const other of [null, "text", [], { products: [{ id: PRODUCT }] }]) assert.equal(madeId(other), null)
})

test("staff changes: kept for 180 days", () => {
  assert.equal(keptSince(Date.parse("2026-12-25T00:00:00Z")).toISOString(), "2026-06-28T00:00:00.000Z")
})

function request(create: (row: object) => Promise<unknown>) {
  const warnings: string[] = []
  const sent: unknown[] = []
  const res = { statusCode: 200, end: () => res, json(answer: unknown) { sent.push(answer); return res.end() } }
  const req = {
    method: "POST", auth_context: facts.auth, route: { path: "/admin/products" }, params: {}, body: { title: "typed" }, headers: { authorization: "Bearer hidden" },
    scope: { resolve: (name: string) => name === "logger" ? { warn: (line: string) => warnings.push(line) } : { createStaffChanges: create } },
  }
  recordStaffChange(req as never, res as never)
  return { req, res, warnings, sent }
}

test("staff changes: written once, with the answer, without what was typed", async () => {
  const rows: object[] = []
  const { res, sent } = request(async (row) => { rows.push(row) })
  assert.deepEqual(rows, [], "not before the answer")
  res.json({ product: { id: PRODUCT, title: "typed" } })
  res.end()
  await new Promise(setImmediate)
  assert.deepEqual(sent, [{ product: { id: PRODUCT, title: "typed" } }], "the answer is unchanged")
  assert.deepEqual(rows, [{ actor_id: "user_1", actor_type: "user", method: "POST", route: "/admin/products", object_id: PRODUCT, status: 200 }])
})

test("staff changes: written also when the browser has gone before the answer", async () => {
  const rows: object[] = []
  const app = createServer((req, res) => {
    Object.assign(req, { auth_context: facts.auth, route: { path: "/admin/products" }, params: {}, scope: { resolve: () => ({ createStaffChanges: async (row: object) => { rows.push(row) } }) } })
    Object.assign(res, { json: (answer: unknown) => res.end(JSON.stringify(answer)) })
    recordStaffChange(req as never, res as never)
    res.once("close", () => (res as never as { json(a: unknown): void }).json({ product: { id: PRODUCT } }))
    call.destroy()
  })
  await new Promise<void>((done) => app.listen(0, "127.0.0.1", done))
  const call = httpRequest({ port: (app.address() as AddressInfo).port, host: "127.0.0.1", method: "POST" })
  const gone = new Promise((done) => call.once("close", done))
  call.on("error", () => {})
  call.end()
  await gone
  for (let i = 0; i < 50 && !rows.length; i++) await new Promise((r) => setTimeout(r, 10))
  app.close()
  assert.equal(rows.length, 1)
})

test("staff changes: a failing or slow database never reaches the request", async () => {
  const failed = request(async () => { throw new Error("no database") })
  failed.res.end()
  await new Promise(setImmediate)
  assert.match(failed.warnings[0], /not recorded \(no database\)/)
  let asked = 0
  let last: ReturnType<typeof request> | undefined
  for (let i = 0; i < 101; i++) {
    last = request(() => { asked++; return new Promise(() => {}) })
    last.res.end()
  }
  assert.equal(asked, 100)
  assert.match(last?.warnings[0] ?? "", /the database is behind/)
})
