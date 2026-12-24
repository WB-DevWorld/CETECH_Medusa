// Checks that the documents still match the repository (DOCUMENTATION_MAINTENANCE.md): links and headings,
// the index, files and settings that are named, addresses and parts of the code that must be documented,
// numbers defined twice, and content that must never be in a public repository. It reads files only. Usage:
//   node scripts/check-docs.mjs
// It cannot tell whether a sentence is true. test/docs.test.ts runs it with `pnpm test`.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, normalize } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const INDEX = "PROJECT_KNOWLEDGE_INDEX.md"
const SETTINGS = "docs/development/CONFIGURATION.md"

/** A heading's anchor, as GitHub makes it. */
export function anchorOf(heading) {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "")
    .replace(/ /g, "-")
}

/** The text without its fenced code blocks (their lines stay, empty, so line numbers hold). */
export function withoutCode(text) {
  let fence = null
  return text.split("\n").map((line) => {
    const mark = /^\s*(```|~~~)/.exec(line)?.[1]
    if (mark && (!fence || fence === mark)) {
      fence = fence ? null : mark
      return ""
    }
    return fence ? "" : line
  }).join("\n")
}

export function anchorsIn(text) {
  const seen = new Map()
  const anchors = new Set()
  for (const line of withoutCode(text).split("\n")) {
    const heading = /^#{1,6}\s+(.*?)\s*#*$/.exec(line)?.[1]
    if (heading) {
      const base = anchorOf(heading)
      const times = seen.get(base) ?? 0
      seen.set(base, times + 1)
      anchors.add(times ? `${base}-${times}` : base)
    }
    for (const [, id] of line.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) anchors.add(id)
  }
  return anchors
}

/** The targets of the Markdown links in a page. Links inside `code` are examples, not links. */
export function linksIn(text) {
  const plain = withoutCode(text).replace(/`[^`\n]*`/g, (code) => "x".repeat(code.length))
  return [...plain.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1])
}

// What must never be in a public repository. A message names the kind and the line, never the value.
const FORBIDDEN = [
  ["a live or test Paystack key", /\bsk_(?:live|test)_[0-9a-f]{20,}/],
  ["a Medusa key", /\b[ps]k_[0-9a-f]{40,}/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ["a cloud access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["the address of a Medusa server", /\bmedusa[a-z0-9-]+\.[a-z0-9-]+\.[a-z]{2,}\b/i],
  ["the address of a server dashboard", /\b(?:dokploy|devserver|prodserver)\.(?!com\b)[a-z0-9-]+\.[a-z]{2,}\b/i],
]
const SAFE_EMAIL = /@(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net|test)|test|invalid|local|users\.noreply\.github\.com|anthropic\.com)$/i

/** Public IPv4 addresses. Private, local and documentation ranges are fine. */
export function publicAddress(text) {
  for (const [ip, a, b, c, d] of text.matchAll(/(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.])/g)) {
    const [p, q, r, s] = [a, b, c, d].map(Number)
    if ([p, q, r, s].some((n) => n > 255)) continue
    const fine = p === 0 || p === 10 || p === 127 || p >= 224 || (p === 172 && q >= 16 && q <= 31) || (p === 192 && q === 168)
      || (p === 192 && q === 0 && r === 2) || (p === 198 && q === 51 && r === 100) || (p === 203 && q === 0 && r === 113)
    if (!fine) return ip
  }
  return null
}

/** What a line holds that must not be public, or null. */
export function forbiddenIn(line) {
  for (const [what, shape] of FORBIDDEN) if (shape.test(line)) return what
  if (publicAddress(line)) return "a public server address"
  // `user@host` in an address with a password, and package@version, are not email addresses.
  for (const [email] of line.matchAll(/(?<![\w:/@.+-])[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/gi)) {
    if (!SAFE_EMAIL.test(email)) return "a real email address"
  }
  return null
}

/** Files named in `backticks` that look like this repository's own (other teams' documents live under docs/ too). */
export function filesNamed(text) {
  const names = []
  for (const [, code] of withoutCode(text).matchAll(/`([^`\n]+)`/g)) {
    const path = code.trim().replace(/^\.\//, "").replace(/:\d+(?:-\d+)?$/, "")
    if (/^(?:src|scripts|ops|test|\.github|docs\/(?:handover|knowledge|quality|project|architecture|development|operations|governance))\/[\w./[\]-]+$/.test(path)) names.push(path)
  }
  return names
}

/** Settings a source file reads from its environment. */
export function settingsRead(source) {
  const names = new Set()
  for (const [, name] of source.matchAll(/\b(?:process\.env|env)\??\.([A-Z][A-Z0-9_]{2,})\b/g)) names.add(name)
  for (const [, name] of source.matchAll(/\b(?:process\.env|env)\["([A-Z][A-Z0-9_]{2,})"\]/g)) names.add(name)
  for (const [, name] of source.matchAll(/\brequired\("([A-Z][A-Z0-9_]{2,})"\)/g)) names.add(name)
  return names
}

/** Settings a compose file takes from Dokploy. */
export function settingsTaken(compose) {
  const live = compose.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n")
  return new Set([...live.matchAll(/(?<!\$)\$\{([A-Z][A-Z0-9_]*)/g)].map((m) => m[1]))
}

/** src/api/store/momo/[order_id]/route.ts is /store/momo/:order_id. */
export function addressOf(routeFile) {
  return routeFile.replace(/^src\/api/, "").replace(/\/route\.ts$/, "").replace(/\[([^\]]+)\]/g, ":$1")
}

/** Numbers that open a table row or a heading more than once, for the register each belongs to. */
export function definedTwice(text, prefix) {
  const seen = new Set()
  const twice = new Set()
  for (const [, id] of text.matchAll(new RegExp(`^(?:\\|\\s*|#{1,6}\\s+)(${prefix}-\\d+)\\b`, "gm"))) (seen.has(id) ? twice : seen).add(id)
  return [...twice]
}

const SKIP = new Set(["node_modules", ".git", ".medusa", ".cache", "0 Chameleon UI-UX Files"])
function filesUnder(root, dir = "") {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    if (SKIP.has(entry.name)) return []
    const path = dir ? `${dir}/${entry.name}` : entry.name
    return entry.isDirectory() ? filesUnder(root, path) : [path]
  })
}

/** Every problem found in the repository at `root`. */
export function checkDocs(root) {
  const problems = []
  const files = filesUnder(root)
  const text = new Map()
  const read = (path) => text.get(path) ?? text.set(path, readFileSync(join(root, path), "utf8")).get(path)
  const pages = files.filter((f) => f.endsWith(".md") && !f.startsWith(".github/"))
  const inside = (path) => !path.startsWith("..") && existsSync(join(root, path))

  // Links and headings.
  const linked = new Map()
  for (const page of pages) {
    const targets = new Set()
    for (const link of linksIn(read(page))) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue
      const [rawPath, anchor] = link.split("#")
      const path = rawPath ? normalize(join(dirname(page), decodeURIComponent(rawPath))).replace(/\/$/, "") : page
      if (!inside(path)) {
        problems.push(`${page}: link to ${link}, which does not exist`)
        continue
      }
      targets.add(path)
      if (anchor && path.endsWith(".md") && !anchorsIn(read(path)).has(decodeURIComponent(anchor))) {
        problems.push(`${page}: link to ${link}, but ${path} has no such heading`)
      }
    }
    linked.set(page, targets)
  }

  // The index leads to every document.
  const indexed = linked.get(INDEX) ?? new Set()
  if (!pages.includes(INDEX)) problems.push(`${INDEX} is missing`)
  for (const page of pages) {
    if (page !== INDEX && page !== "README.md" && !indexed.has(page)) problems.push(`${page}: not in ${INDEX}`)
  }

  // Files named in the text.
  for (const page of pages) {
    for (const name of new Set(filesNamed(read(page)))) {
      if (!inside(name.replace(/\/$/, "")) && !MOVED.has(name)) problems.push(`${page}: names \`${name}\`, which does not exist`)
    }
  }

  // Settings.
  const described = pages.includes(SETTINGS) ? read(SETTINGS) : ""
  const names = new Map()
  const note = (set, file) => { for (const n of set) if (!names.has(n)) names.set(n, file) }
  for (const f of files) {
    if (/^(?:src|scripts|ops)\/.*\.(?:ts|mjs|cjs)$/.test(f) || f === "medusa-config.ts") note(settingsRead(read(f)), f)
    if (/^ops\/compose\..*\.yml$/.test(f)) note(settingsTaken(read(f)), f)
  }
  for (const [name, file] of names) {
    if (!new RegExp(`\`${name}\``).test(described)) problems.push(`${file}: uses the setting ${name}, which ${SETTINGS} does not describe`)
  }

  // Parts of the code that must be documented somewhere particular.
  const must = (page, shown, why) => {
    if (!pages.includes(page) || !read(page).includes(shown)) problems.push(`${page}: does not mention ${shown} (${why})`)
  }
  for (const f of files) {
    if (/^src\/api\/.*\/route\.ts$/.test(f)) must("docs/architecture/API_REFERENCE.md", `${addressOf(f)}`, f)
    const part = /^src\/(?:jobs|subscribers|workflows\/hooks)\/([\w-]+)\.ts$/.exec(f)?.[1] ?? /^src\/modules\/([\w-]+)\/index\.ts$/.exec(f)?.[1]
    if (part) must("docs/handover/ARCHITECTURE.md", `\`${part}\``, f)
    if (/^scripts\/[\w-]+\.(?:mjs|cjs)$/.test(f)) must("docs/development/DEVELOPMENT_GUIDE.md", f.split("/").pop(), f)
  }

  // Numbers.
  for (const [page, prefix] of [["docs/handover/DECISION-REGISTER.md", "CM"], ["docs/knowledge/LESSONS_LEARNED.md", "LL"], ["docs/quality/EXPERIENCE-AUDIT.md", "MX"], ["docs/project/RISKS_AND_MITIGATIONS.md", "R"]]) {
    if (pages.includes(page)) for (const id of definedTwice(read(page), prefix)) problems.push(`${page}: ${id} is defined twice`)
  }

  // Content that must not be public.
  for (const page of [...pages, ".env.template"].filter(inside)) {
    read(page).split("\n").forEach((line, i) => {
      const what = forbiddenIn(line)
      if (what) problems.push(`${page}:${i + 1}: holds ${what}`)
    })
  }
  return { problems, pages: pages.length }
}

// Files that records of the past name on purpose: they were in ContentDomains before the move here.
const MOVED = new Set(["ops/Dockerfile.commerce", "ops/compose.commerce.yml", "ops/compose.yml"])

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..")
  const { problems, pages } = checkDocs(root)
  for (const p of problems) console.log(`problem  ${p}`)
  console.log(problems.length ? `${problems.length} problem(s) in ${pages} documents` : `documents match the repository (${pages} documents)`)
  if (problems.length) process.exitCode = 1
}
