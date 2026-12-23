// Runs Medusa's database changes before the server starts. All three servers may start together, so a
// PostgreSQL lock lets one do it while the others wait (and then find nothing left to do).
import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"

const require = createRequire("/srv/node_modules/@medusajs/framework/package.json")
const pg = require("@medusajs/framework/pg")

const LOCK = 742001
for (let attempt = 1; ; attempt++) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  client.on("error", () => {})
  try {
    await client.connect()
    await client.query("select pg_advisory_lock($1)", [LOCK])
    const run = spawnSync("/srv/node_modules/.bin/medusa", ["db:migrate"], { stdio: "inherit" })
    if (run.status !== 0) throw new Error(`medusa db:migrate ended with ${run.status}`)
    await client.end()
    break
  } catch (e) {
    await client.end().catch(() => {})
    console.error(`migrate: try ${attempt} failed (${e.message})`)
    if (attempt >= 30) process.exit(1)
    await new Promise((r) => setTimeout(r, 5000))
  }
}
