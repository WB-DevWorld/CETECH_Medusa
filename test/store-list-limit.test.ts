import { test } from "node:test"
import assert from "node:assert/strict"
import { listRefusal, MOST_IN_A_LIST } from "../src/lib/store-list-limit.ts"

test("a shop's list: what the shops ask for passes, longer is refused", () => {
  for (const used of ["1", "24", "100", "200", "500"]) assert.equal(listRefusal(used), null, used)
  assert.equal(MOST_IN_A_LIST, 500)
  for (const long of ["501", "100000", " 100000", "501abc", "+900"]) assert.match(listRefusal(long) ?? "", /at most 500/, long)
  assert.match(listRefusal("-1") ?? "", /below 0/)
})

test("a shop's list: no limit, or one that is not a number, is left to Medusa", () => {
  for (const other of [undefined, "", "abc", ["100000"], { a: "1" }]) assert.equal(listRefusal(other), null)
})
