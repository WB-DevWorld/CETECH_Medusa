import { readFile } from "node:fs/promises"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

// Which commit of `main` this server was built from, so a staging release can prove that the new
// version is the one answering (scripts/check-live.mjs). The commit is public: so is the repository.
// The RELEASE file is written by ops/release-staging.sh; without it (local, CI, production) the
// answer is "unknown".
export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  const text = await readFile("RELEASE", "utf8").catch(() => "")
  const commit = /^[0-9a-f]{40}$/.test(text.trim()) ? text.trim() : "unknown"
  res.setHeader("cache-control", "no-store")
  res.json({ commit })
}
