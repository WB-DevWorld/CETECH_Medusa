import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

// A name that matches no widget is ignored without a word, and the guidance falls to the bottom of its page.
test("the page layout names each of our guidance widgets by its own id and zone", () => {
  const layout = readFileSync("src/migration-scripts/guidance-first.ts", "utf8")
  const named = [...layout.matchAll(/"([a-z.]+)": \{ "widget:([a-z-]+)"/g)].map(([, zone, id]) => `${id} in ${zone}`)
  const widgets = readdirSync("src/admin/widgets").map((f) => readFileSync(`src/admin/widgets/${f}`, "utf8"))
  const made = widgets.flatMap((w) => [...w.matchAll(/defineWidgetConfig\(\{ id: "([^"]+)", zone: "([^"]+)" \}/g)].map(([, id, zone]) => `${id} in ${zone}`))
  assert.equal(named.length, 3)
  assert.deepEqual(named.sort(), made.sort())
})
