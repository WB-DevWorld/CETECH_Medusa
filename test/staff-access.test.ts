import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { isInvited, isPerson, openWithoutSecondStep, passedSecondStep, passwordProblem, secondStepRequired } from "../src/lib/staff-access.ts"

test("the second step is required only when the setting says so", () => {
  assert.equal(secondStepRequired({ STAFF_SECOND_STEP: "required" }), true)
  for (const v of [undefined, "", "no", "true"]) assert.equal(secondStepRequired({ STAFF_SECOND_STEP: v }), false)
})

test("only a signed-in person is asked for it, never a key or somebody accepting an invitation", () => {
  assert.equal(isPerson({ actor_type: "user", actor_id: "user_1" }), true)
  for (const a of [undefined, { actor_type: "api-key", actor_id: "apk_1" }, { actor_type: "user", actor_id: "" }]) assert.equal(isPerson(a), false)
  assert.equal(passedSecondStep({ mfa_challenge_completed_at: "2026-12-28T09:00:00Z" }), true)
  assert.equal(passedSecondStep({ mfa_challenge_completed_at: null }), false)
})

test("without it only the profile and Admin's own frame can be read", () => {
  for (const u of ["/admin/users/me", "/admin/users/me/?fields=id", "/admin/stores", "/admin/layouts/profile.details/configuration"]) assert.equal(openWithoutSecondStep("GET", u), true, u)
  for (const u of ["/admin/orders", "/admin/users", "/admin/users/me/../../orders", "/admin/orders?x=/admin/users/me", "/ADMIN/orders", "/admin/layouts/a/b/configuration", "", "/admin/api-keys"]) assert.equal(openWithoutSecondStep("GET", u), false, u)
  assert.equal(openWithoutSecondStep("POST", "/admin/users/me"), false)
})

test("a staff password is long and not easy to guess", () => {
  assert.equal(passwordProblem("four plain words 7", "ama@shop.example"), null)
  assert.match(passwordProblem("short")!, /at least 12/)
  assert.match(passwordProblem(undefined)!, /at least 12/)
  for (const p of ["aaaaaaaaaaaaaaa", "MyPassword2026", "cetech-tools-1", "kwame-mensah-9"]) assert.match(passwordProblem(p, "Kwame@shop.example")!, /easy to guess/)
})

test("an invitation counts for its address while it is open", () => {
  const soon = new Date(Date.now() + 60_000), invite = { email: "Ama@shop.example", accepted: false, expires_at: soon }
  assert.equal(isInvited(" ama@shop.example ", [invite]), true)
  assert.equal(isInvited("kofi@shop.example", [invite]), false)
  assert.equal(isInvited("ama@shop.example", [{ ...invite, accepted: true }]), false)
  assert.equal(isInvited("ama@shop.example", [{ ...invite, expires_at: new Date(0) }]), false)
  for (const e of [undefined, "", { $ne: null }]) assert.equal(isInvited(e, [invite]), false)
})

test("the image build gets the patch, and the patch is what the lockfile was made with", () => {
  assert.match(readFileSync("Dockerfile", "utf8"), /COPY patches[^]*pnpm install/)
  assert.match(readFileSync("node_modules/@medusajs/medusa/dist/loaders/api.js", "utf8"), /arrayLimit: 1000/)
})
