// The "owner-gate" check: a pull request that touches a path in .github/owner-paths passes only when
// someone with rights in this repository has commented `Approved-SHA: <the exact last commit>`.
// An agent writes that comment only after the owner approved the change in their own words, and links
// them. A new commit needs a new approval. Run by .github/workflows/owner-gate.yml, from the base
// branch's copy, so a pull request cannot loosen the list it is judged by.
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

export const readPatterns = (text) => text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))

/** The changed files that wait for the owner. A moved file counts under both names. */
export function ownerFiles(files, patterns) {
  const names = files.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean))
  return [...new Set(names)].filter((n) => patterns.some((p) => n.startsWith(p)))
}

const TRUSTED = new Set(["OWNER", "MEMBER", "COLLABORATOR"])
export function approved(comments, sha) {
  return comments.some((c) => TRUSTED.has(c.author_association) && new RegExp(`^Approved-SHA:\\s*${sha}\\s*$`, "m").test((c.body ?? "").replace(/\r/g, "")))
}

async function all(path) {
  const out = []
  for (let page = 1; ; page++) {
    const res = await fetch(`${process.env.GITHUB_API_URL}/repos/${process.env.GITHUB_REPOSITORY}${path}?per_page=100&page=${page}`, {
      headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json" },
    })
    if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`)
    const items = await res.json()
    out.push(...items)
    if (items.length < 100) return out
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { PR_NUMBER, HEAD_SHA, OWNER_PATHS_FILE, CHANGED_FILES } = process.env
  const files = await all(`/pulls/${PR_NUMBER}/files`)
  // GitHub lists at most 3,000 files: a longer change cannot be judged, so it waits.
  if (files.length < Number(CHANGED_FILES)) throw new Error("Not every changed file could be listed, so this waits for the owner.")
  const hits = ownerFiles(files, readPatterns(readFileSync(OWNER_PATHS_FILE, "utf8")))
  if (!hits.length) console.log("No owner paths changed.")
  else if (approved(await all(`/issues/${PR_NUMBER}/comments`), HEAD_SHA)) console.log(`Approved for ${HEAD_SHA}: ${hits.join(", ")}`)
  else {
    console.log(`This changes files that wait for the owner:\n${hits.map((h) => `- ${h}`).join("\n")}\nAfter the owner's yes, comment "Approved-SHA: ${HEAD_SHA}" with a link to it, then re-run this check.`)
    process.exit(1)
  }
}
