import { test } from "node:test"
import assert from "node:assert/strict"
import { OUTSIDE_AREA, outsideAreaMessage } from "../src/lib/delivery-area.ts"
import { DELIVERY_SERVICES } from "../src/scripts/ghana.ts"

const ACCRA_ONLY = ["cb-delivery-same-day", "cb-delivery-next-day", "cetech-delivery-same-day", "cetech-delivery-next-day"]

test("delivery area: Greater Accra passes however it is written", () => {
  for (const code of ACCRA_ONLY) {
    for (const region of ["Greater Accra", "greater accra", " GREATER  ACCRA ", "Greater-Accra", "Greater Accra Region", "Accra", "GH-AA", "gh-aa"]) {
      assert.equal(outsideAreaMessage(code, region), null, `${code} for "${region}"`)
    }
  }
})

test("delivery area: every other region of Ghana is refused, with a sentence to show", () => {
  const others = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North", "Ashanti Region", "GH-AH"]
  for (const code of ACCRA_ONLY) {
    for (const region of others) assert.ok(outsideAreaMessage(code, region)?.startsWith(OUTSIDE_AREA), `${code} for "${region}"`)
  }
})

test("delivery area: an address without a region passes, as Matlao sends none", () => {
  for (const code of ACCRA_ONLY) for (const region of [undefined, null, "", "  ", "-"]) assert.equal(outsideAreaMessage(code, region), null)
})

test("delivery area: the other choices go anywhere", () => {
  for (const code of ["cb-delivery", "cb-delivery-station", "cb-pickup", "cb-delivery-rider", "", null, undefined]) assert.equal(outsideAreaMessage(code, "Ashanti"), null)
})

test("delivery area: it covers exactly the services sold as Greater Accra", () => {
  for (const s of DELIVERY_SERVICES) {
    assert.equal(outsideAreaMessage(`cb-${s.code}`, "Ashanti") !== null, / in Greater Accra$/.test(s.optionName), s.code)
  }
})
