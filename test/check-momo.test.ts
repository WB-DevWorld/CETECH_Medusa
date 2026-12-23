import assert from "node:assert/strict"
import test from "node:test"
// @ts-ignore: a plain script, run by hand on staging.
import { allowedBase, freshProblems, promiseOk } from "../scripts/check-momo.mjs"

const fresh = { status: "awaiting_payment", seconds_left: 899, can_extend: false, extended: false, amount: 1200, account: { name: "Staging Test Account", number: "0200000000" }, message: "Pay within 15 minutes." }

test("MoMo check: runs only on staging or this computer", () => {
  assert.equal(allowedBase("https://medusastaging.example.com"), true)
  assert.equal(allowedBase("http://localhost:9000"), true)
  assert.equal(allowedBase("https://medusa.example.com"), false)
  assert.equal(allowedBase("not a url"), false)
})

test("MoMo check: a fresh waiting screen passes; each wrong part is named", () => {
  assert.deepEqual(freshProblems(fresh, 1200), [])
  assert.match(freshProblems({ ...fresh, status: "submitted" }, 1200).join(), /not awaiting_payment/)
  assert.match(freshProblems({ ...fresh, seconds_left: 300 }, 1200).join(), /300 seconds left/)
  assert.match(freshProblems({ ...fresh, can_extend: true }, 1200).join(), /extension is offered at once/)
  assert.match(freshProblems({ ...fresh, account: null }, 1200).join(), /no account/)
  assert.match(freshProblems(fresh, 1250).join(), /not the order's 1250/)
})

test("MoMo check: the promise after proof is one of the two the shop makes", () => {
  assert.equal(promiseOk("Thank you. Please check again within 1 hour."), true)
  assert.equal(promiseOk("We will check it by 9:30 am tomorrow."), true)
  assert.equal(promiseOk("Thank you."), false)
})
