import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { addressOf, anchorOf, anchorsIn, checkDocs, definedTwice, filesNamed, forbiddenIn, linksIn, settingsRead, settingsTaken } from "../scripts/check-docs.mjs"

// The rules are in DOCUMENTATION_MAINTENANCE.md. If this fails, `node scripts/check-docs.mjs` lists every problem.

const repository = join(dirname(fileURLToPath(import.meta.url)), "..")

test("the documents match the repository", () => {
  const { problems } = checkDocs(repository)
  assert.deepEqual(problems, [])
})

test("headings become the anchors GitHub makes", () => {
  assert.equal(anchorOf("Each shop's return page and label (CM-035)"), "each-shops-return-page-and-label-cm-035")
  assert.equal(anchorOf("What `medusa` does"), "what-medusa-does")
  assert.deepEqual([...anchorsIn("# One\n```\n# not a heading\n```\n## Two\n## Two\n")], ["one", "two", "two-1"])
})

test("links are found, examples in code are not", () => {
  assert.deepEqual(linksIn("[a](b.md#c) and `[x](y.md)`\n```\n[z](z.md)\n```\n"), ["b.md#c"])
})

test("files and settings that are named are found", () => {
  assert.deepEqual(filesNamed("`src/lib/momo.ts:12`, `pnpm test`, `docs/of/another/team.md`"), ["src/lib/momo.ts"])
  assert.deepEqual([...settingsRead('process.env.ONE; env.TWO?.trim(); required("THREE"); notenv.FOUR')], ["ONE", "TWO", "THREE"])
  assert.deepEqual([...settingsTaken("A: ${ONE:-x}\n# ${TWO}\nB: $${THREE}")], ["ONE"])
  assert.equal(addressOf("src/api/store/momo/[order_id]/proof/route.ts"), "/store/momo/:order_id/proof")
  assert.deepEqual(definedTwice("| CM-001 | a |\n| CM-002 | see CM-001 |\n| CM-001 | b |", "CM"), ["CM-001"])
})

test("keys, server addresses and real emails are caught; examples are not", () => {
  // Put together here, so that no secret scanner mistakes the examples for real ones.
  const bad = [
    ["sk", "live", "a1".repeat(12)].join("_"),
    ["pk", "0f".repeat(32)].join("_"),
    "a server at " + ["8", "8", "4", "4"].join("."),
    "https://" + ["medusashop", "a-company", "com"].join("."),
    "write to " + ["someone", "a-company.com"].join("@"),
  ]
  for (const line of bad) assert.ok(forbiddenIn(line), "should be refused")
  const fine = [
    "sk_live_… and pk_...", "10.77.0.0/24, 127.0.0.1, 192.168.1.4", "you@example.test",
    "postgres://medusa:secret@medusa-postgres:5432/x", "https://docs.medusajs.com", "actions/checkout@v7", "pnpm@10.28.0",
  ]
  for (const line of fine) assert.equal(forbiddenIn(line), null, line)
})

test("a page that drifts from the code is reported", () => {
  const root = mkdtempSync(join(tmpdir(), "docs-"))
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  put("PROJECT_KNOWLEDGE_INDEX.md", "# Index\n[a](docs/a.md#gone)\n")
  put("docs/a.md", "# A\n[lost](lost.md) and `src/lib/lost.ts`\n")
  put("docs/b.md", "# B\n")
  put("src/api/store/new/[id]/route.ts", "export const x = process.env.NEW_SETTING")
  const found = checkDocs(root).problems.join("\n")
  for (const part of ["no such heading", "lost.md", "src/lib/lost.ts", "docs/b.md: not in", "NEW_SETTING", "/store/new/:id"]) assert.ok(found.includes(part), part)
})

// LL-031, LL-061: a setting that compose does not pass on never reaches the program, and nothing complains.
test("every setting the server reads is passed on by the compose files", () => {
  const read = (path: string) => readFileSync(join(repository, path), "utf8")
  const server = readdirSync(join(repository, "src"), { recursive: true }).map(String)
    .filter((f) => /\.ts$/.test(f) && !/^(?:scripts|admin)\//.test(f)).map((f) => `src/${f}`).concat("medusa-config.ts")
  const used = new Set(server.flatMap((f) => [...settingsRead(read(f))]))
  // Not passed on purpose. Give the reason with each new line.
  const typedForOneRun = ["MEDUSA_ALLOW_MANUAL_PAYMENT", "MEDUSA_ALLOW_SAMPLES", "CONFIRMED"]
  const knownIssue = ["PAYSTACK_RECONCILE"] // docs/knowledge/KNOWN_ISSUES_AND_TECHNICAL_DEBT.md
  const threeServersOnly = ["MEDUSA_WORKER_MODE", "MEDUSA_DISABLE_ADMIN", "S3_BUCKET", "S3_REGION", "S3_ENDPOINT", "S3_FILE_URL", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]
  const notOnStaging = ["MEDUSA_ENV", "PAYSTACK_ALLOW_TEST_KEY"]
  const missing = (file: string, fine: string[]) => {
    const compose = read(file)
    return [...used].filter((name) => !fine.includes(name) && !new RegExp(`^\\s+${name}:`, "m").test(compose))
  }
  assert.ok(used.has("DATABASE_URL"))
  assert.deepEqual(missing("ops/compose.cluster.yml", [...typedForOneRun, ...knownIssue]), [])
  assert.deepEqual(missing("ops/compose.dokploy.yml", [...typedForOneRun, ...knownIssue, ...threeServersOnly, ...notOnStaging]), [])
})
