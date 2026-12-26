import { test } from "node:test"
import assert from "node:assert/strict"
import { companyOnLine, ratesForLine, sellerOf, stampedMetadata } from "../src/lib/sellers.ts"
import { parseRate, rateChange, RateError } from "../src/lib/daily-rate.ts"
import { AddressError, dollarsInGhana, parseAddress } from "../src/lib/delivery-address.ts"
import { bridgeMayCall } from "../src/lib/bridge-access.ts"

const cb = { company: "cb", company_name: "Consolidated Businesses" }
const intl = { company: "intl", company_name: "Intl Buyers Company" }
const meta = { other: 1, cetech_sellers: { sc_m: { ghs: cb, usd: intl }, sc_n: { ghs: { company: " CETECH " } } } }

test("the shop and the currency decide the seller (CM-037)", () => {
  assert.deepEqual(sellerOf(meta, "sc_m", "ghs"), cb)
  assert.deepEqual(sellerOf(meta, "sc_m", "USD"), intl)
  assert.deepEqual(sellerOf(meta, "sc_n", "ghs"), { company: "cetech", company_name: "cetech" })
  assert.equal(sellerOf(meta, "sc_n", "usd"), null)
  assert.equal(sellerOf(meta, "sc_x", "ghs"), null)
  assert.equal(sellerOf(meta, null, "ghs"), null)
})

test("without the field nothing changes; a broken field sells nothing", () => {
  for (const m of [undefined, null, {}, { company: "cb" }, { cetech_sellers: null }, { cetech_sellers: {} }]) assert.equal(sellerOf(m, "sc_m", "ghs"), undefined)
  for (const v of ["x", [], { sc_m: [] }, { sc_m: { ghs: "cb" } }, { sc_m: { ghs: { company: 5 } } }, { sc_m: { ghs: { company: "a b" } } }]) {
    assert.equal(sellerOf({ cetech_sellers: v }, "sc_m", "ghs"), null)
  }
  assert.equal(sellerOf({ cetech_sellers: { sc_m: {} } }, "constructor", "name"), null)
})

test("a company's own SKU goes on the line; one we can't read is left out (CM-057)", () => {
  const sold = (sku: unknown) => sellerOf({ cetech_sellers: { sc_m: { ghs: { ...cb, sku } } } }, "sc_m", "ghs")
  assert.deepEqual(sold(" CB-000123 "), { ...cb, sku: "CB-000123" })
  for (const bad of [undefined, null, 5, "", "<b>", "x".repeat(65)]) assert.deepEqual(sold(bad), cb)
  const own = { ...cb, sku: "CB-000123" }
  assert.deepEqual(stampedMetadata({ cetech_seller: cb }, own), { cetech_seller: own })
  assert.deepEqual(stampedMetadata({ cetech_seller: own }, cb), { cetech_seller: cb })
  assert.deepEqual(stampedMetadata({ cetech_seller: { ...own, sku: "fake" } }, own), { cetech_seller: own })
  assert.equal(stampedMetadata({ cetech_seller: own }, own), null)
})

test("the server's seller replaces whatever the storefront sent", () => {
  assert.deepEqual(stampedMetadata({ owner: "o", cetech_seller: { company: "fake" } }, intl), { owner: "o", cetech_seller: intl })
  assert.deepEqual(stampedMetadata(null, cb), { cetech_seller: cb })
  assert.equal(stampedMetadata({ cetech_seller: { company_name: cb.company_name, company: "cb" } }, cb), null)
  assert.deepEqual(stampedMetadata({ cetech_seller: { ...cb, extra: 1 } }, cb), { cetech_seller: cb })
  assert.deepEqual(stampedMetadata({ owner: "o", cetech_seller: intl }, undefined), { owner: "o", cetech_seller: "" })
  assert.equal(stampedMetadata({ owner: "o" }, undefined), null)
  assert.equal(stampedMetadata(null, null), null)
  assert.equal(companyOnLine({ cetech_seller: intl }), "intl")
  assert.equal(companyOnLine({ company: "cb" }), null)
})

test("a line with its own seller uses that seller's rate, any other line keeps Medusa's", () => {
  const picked = [{ name: "cb", rate: 20 }]
  const context = { seller_rates: { l1: { name: "intl", rate: 0 } } }
  assert.deepEqual(ratesForLine("l1", picked, context), [{ name: "intl", rate: 0 }])
  assert.equal(ratesForLine("l2", picked, context), picked)
  assert.equal(ratesForLine("l1", picked, undefined), picked)
})

const day = { from: "usd", to: "ghs", rate: "12.50", date: "2026-12-24", valid_until: "2026-12-27", source: "ERPNext" }
test("the daily rate is checked, and an older day never replaces a newer one", () => {
  assert.deepEqual(parseRate({ ...day, from: "USD", rate: " 12.50 " }, "2026-12-24"), day)
  for (const bad of [null, [], { ...day, rate: 12.5 }, { ...day, rate: "0" }, { ...day, rate: "-1" }, { ...day, rate: "1e3" }, { ...day, rate: "12,5" }, { ...day, from: "ghs", to: "usd" },
    { ...day, date: "2026-12-25" }, { ...day, date: "2026-02-30" }, { ...day, date: "24/12/2026" }, { ...day, valid_until: undefined }, { ...day, valid_until: "2026-12-23" }, { ...day, source: "" }, { ...day, extra: 1 }]) {
    assert.throws(() => parseRate(bad, "2026-12-24"), RateError)
  }
  assert.equal(rateChange(undefined, day as never), "new")
  assert.equal(rateChange({ source: "ERPNext", ...day }, day as never), "same")
  assert.equal(rateChange({ ...day, rate: "12.40" }, day as never), "new")
  assert.equal(rateChange({ ...day, date: "2026-12-25" }, day as never), "older")
})

test("a new address replaces the whole old one", () => {
  const a = parseAddress({ country_code: "US", city: " Austin ", province: "" })
  assert.equal(a.country_code, "us"); assert.equal(a.city, "Austin"); assert.equal(a.province, null); assert.equal(a.address_1, null)
  for (const bad of [null, {}, { country_code: "usa" }, { country_code: "us", city: 5 }, { country_code: "us", id: "x" }]) assert.throws(() => parseAddress(bad), AddressError)
})

test("dollars are refused for a delivery or billing address in Ghana, cedis never", () => {
  assert.equal(dollarsInGhana("usd", "gh", null), true)
  assert.equal(dollarsInGhana("USD", "us", "GH"), true)
  assert.equal(dollarsInGhana("usd", "us", undefined), false)
  assert.equal(dollarsInGhana("ghs", "gh", "gh"), false)
})

test("the Bridge's key may set the rate, never a region", () => {
  assert.equal(bridgeMayCall("POST", "/admin/bridge/exchange-rate", day).allowed, true)
  assert.equal(bridgeMayCall("POST", "/admin/regions/reg_1", {}).allowed, false)
})
