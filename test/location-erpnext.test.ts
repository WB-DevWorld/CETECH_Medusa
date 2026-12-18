import { test } from "node:test"
import assert from "node:assert/strict"
import { erpnextMetadataUpdate } from "../src/lib/location-erpnext.ts"

const env = { ERPNEXT_COMPANY: "Example Co", ERPNEXT_WAREHOUSE: "Stores - EX", ERPNEXT_COST_CENTER: "Main - EX" }

test("the ERPNext names are set and the rest of the metadata stays", () => {
  const { metadata, changed } = erpnextMetadataUpdate({ company: "cetech", erpnext_company: "Old", erpnext_warehouse: "Stores - EX", placeholder: true }, { ...env, ERPNEXT_TAX_ACCOUNT: " VAT - EX " })
  assert.deepEqual(metadata, { company: "cetech", erpnext_company: "Example Co", erpnext_warehouse: "Stores - EX", erpnext_cost_center: "Main - EX", erpnext_tax_account: "VAT - EX", placeholder: true })
  assert.deepEqual(changed.sort(), ["erpnext_company", "erpnext_cost_center", "erpnext_tax_account"])
})

test("running it again changes nothing; CONFIRMED=yes clears the placeholder", () => {
  const first = erpnextMetadataUpdate({ company: "cetech", placeholder: true }, env).metadata
  assert.deepEqual(erpnextMetadataUpdate(first, env).changed, [])
  assert.deepEqual(erpnextMetadataUpdate(first, { ...env, CONFIRMED: "yes" }).changed, ["placeholder"])
})

test("a missing required name changes nothing", () => {
  assert.throws(() => erpnextMetadataUpdate({}, { ERPNEXT_COMPANY: "X" }), /ERPNEXT_WAREHOUSE, ERPNEXT_COST_CENTER/)
})
