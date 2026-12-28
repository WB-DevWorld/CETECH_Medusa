import { test } from "node:test"
import assert from "node:assert/strict"
import { isList, mayUpload } from "../src/lib/product-files.ts"

const file = (originalname: string, mimetype: string) => ({ originalname, mimetype })

test("pictures, PDFs and other files are refused in Medusa Admin (CM-046)", () => {
  for (const f of [
    file("front.jpg", "image/jpeg"), file("front.webp", "image/webp"), file("logo.svg", "image/svg+xml"),
    file("invoice.pdf", "application/pdf"), file("page.html", "text/html"), file("papers.zip", "application/zip"),
  ]) assert.equal(mayUpload([f]), false, f.originalname)
})

test("a file that only calls itself a list is refused", () => {
  assert.equal(isList(file("front.csv", "image/jpeg")), false)
  assert.equal(isList(file("page.html", "text/csv")), false)
  assert.equal(isList(file("list.csv.pdf", "text/csv")), false)
})

test("a list still passes, alone only", () => {
  assert.equal(mayUpload([file("products.csv", "text/csv")]), true)
  assert.equal(mayUpload([file("Products.CSV", "text/csv; charset=utf-8")]), true)
  assert.equal(mayUpload([file("products.csv", "application/vnd.ms-excel")]), true)
  assert.equal(mayUpload([file("products.csv", "text/csv"), file("front.jpg", "image/jpeg")]), false)
})

test("nothing to judge is refused", () => {
  assert.equal(mayUpload([]), false)
  assert.equal(mayUpload(undefined), false)
  assert.equal(mayUpload([{}]), false)
})
