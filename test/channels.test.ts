import { test } from "node:test"
import assert from "node:assert/strict"
import { CHANNELS, COMPANIES, DELIVERY_SERVICES } from "../src/scripts/ghana.ts"
import { channelIdsFor, newerDescription, sellsOnly, shopLabel, withCompany } from "../src/scripts/channels.ts"

const setting = { matlao: ["cetech", "cb"], nextjs: ["cetech"] }

test("CETECH sells in both channels; Consolidated Businesses only on Matlao", () => {
  assert.deepEqual(channelIdsFor("cetech", setting), ["matlao", "nextjs"])
  assert.deepEqual(channelIdsFor("cb", setting), ["matlao"])
})

test("both storefronts start selling Consolidated Businesses only (CM-024, CM-029)", () => {
  for (const name of ["Matlao shop", "CETECH Next.js shop"]) {
    const channel = CHANNELS.find((c) => c.name === name)
    assert.deepEqual(channel?.companies, ["cb"], name)
    assert.equal(channel?.fixed, false, name)
  }
})

test("a company switched off in Matlao's setting drops out", () => {
  assert.deepEqual(channelIdsFor("cetech", { matlao: ["cb"] }), [])
})

test("another ERPNext company can be added to Matlao, never to a fixed channel", () => {
  const next = withCompany(setting, "acme", ["matlao"], ["nextjs"])
  assert.deepEqual(next.matlao, ["cetech", "cb", "acme"])
  assert.deepEqual(channelIdsFor("acme", next), ["matlao"])
  assert.deepEqual(setting.matlao, ["cetech", "cb"], "the old setting is not changed")
  assert.deepEqual(withCompany(next, "acme", ["matlao"]).matlao, next.matlao, "adding twice changes nothing")
  assert.throws(() => withCompany(setting, "acme", ["nextjs"], ["nextjs"]), /fixed/)
})

test("every starting company has its own location, warehouse and cost centre", () => {
  assert.equal(new Set(COMPANIES.map((c) => c.location.name)).size, COMPANIES.length)
  assert.equal(new Set(COMPANIES.map((c) => c.location.erpnextWarehouse)).size, COMPANIES.length)
  assert.equal(new Set(COMPANIES.map((c) => c.location.erpnextCostCenter)).size, COMPANIES.length)
})

test("renaming a company's short word keeps the rest of the setting", async () => {
  const { renamedCompany } = await import("../src/scripts/channels.ts")
  assert.deepEqual(renamedCompany({ m: ["cetech", "consolidated"], n: ["cetech"] }, "consolidated", "cb"), { m: ["cetech", "cb"], n: ["cetech"] })
  assert.deepEqual(renamedCompany({ m: ["cetech", "cb"] }, "consolidated", "cb"), { m: ["cetech", "cb"] })
})

test("taking a company out of a channel leaves the others (CM-028)", async () => {
  const { withoutCompany } = await import("../src/scripts/channels.ts")
  const before = { matlao: ["cetech", "cb"], nextjs: ["cetech"] }
  const after = withoutCompany(before, "cetech", ["matlao"])
  assert.deepEqual(after, { matlao: ["cb"], nextjs: ["cetech"] })
  assert.deepEqual(withoutCompany(after, "cetech", ["matlao"]), after, "removing twice changes nothing")
  assert.deepEqual(before.matlao, ["cetech", "cb"], "the input is not changed")
})

test("a channel can be set to one company, even a fixed one (CM-029)", async () => {
  const { onlyCompany } = await import("../src/scripts/channels.ts")
  const before = { matlao: ["cb"], nextjs: ["cetech"] }
  assert.deepEqual(onlyCompany(before, "cb", "nextjs"), { matlao: ["cb"], nextjs: ["cb"] })
  assert.deepEqual(before.nextjs, ["cetech"], "the input is not changed")
})

test("a renamed company's delivery option codes follow, and nobody else's", async () => {
  const { renamedOptionCode } = await import("../src/scripts/channels.ts")
  assert.equal(renamedOptionCode("consolidated-delivery", "consolidated", "cb"), "cb-delivery")
  assert.equal(renamedOptionCode("consolidated-delivery-next-day", "consolidated", "cb"), "cb-delivery-next-day")
  assert.equal(renamedOptionCode("cb-pickup", "consolidated", "cb"), "cb-pickup")
  assert.equal(renamedOptionCode("cetech-delivery", "consolidated", "cb"), "cetech-delivery")
  assert.equal(renamedOptionCode("consolidatedx-delivery", "consolidated", "cb"), "consolidatedx-delivery")
})

test("delivery words promise no Sunday, and an earlier description is never today's (CM-047)", () => {
  for (const service of DELIVERY_SERVICES.filter((s) => s.code !== "delivery-station")) {
    assert.match(service.description, /We deliver Monday to Saturday\./, service.code)
    assert.ok(service.earlier.length > 0, service.code)
  }
  for (const service of DELIVERY_SERVICES) assert.ok(!(service.earlier as readonly string[]).includes(service.description), service.code)
})

test("only our own earlier words are replaced on a delivery choice; staff's words stay (CM-047)", () => {
  const [service] = DELIVERY_SERVICES
  assert.equal(newerDescription(service, service.earlier[0]), service.description)
  for (const kept of [service.description, "Typed by staff", "", null, undefined]) assert.equal(newerDescription(service, kept), undefined)
})

test("a company that sells without its location is not linked there (CM-037)", () => {
  const setting = { matlao: ["cb", "cetech"], nextjs: ["cetech"] }
  assert.deepEqual(channelIdsFor("cetech", setting, { matlao: ["cetech"] }), ["nextjs"])
  assert.deepEqual(channelIdsFor("cb", setting, { matlao: ["cetech"] }), ["matlao"])
  assert.deepEqual(channelIdsFor("cetech", setting), ["matlao", "nextjs"])
})

test("a new shop: its suggested label, and when nothing is left to set up (CM-051)", () => {
  for (const [name, label] of [["Acme Tools", "acme-tools-shop"], ["Café Shop", "cafe-shop"], ["  ???", "new-shop"]]) assert.equal(shopLabel(name), label)
  const locations = [{ company: "cb", channelIds: ["m", "new"] }, { company: "cetech", channelIds: ["m"] }]
  assert.equal(sellsOnly("cb", "new", { new: ["cb"] }, {}, locations), true)
  assert.equal(sellsOnly("cb", "new", {}, {}, locations), false)
  assert.equal(sellsOnly("cb", "new", { new: ["cb"] }, { new: ["cb"] }, locations), false)
  assert.equal(sellsOnly("cb", "m", { m: ["cb"] }, {}, locations), false, "another company's location is linked")
  assert.equal(sellsOnly("cb", "other", { other: ["cb"] }, {}, locations), false, "its own location is not linked")
})
