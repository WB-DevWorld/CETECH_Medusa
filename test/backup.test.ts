import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const script = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../ops/backup.sh"), "utf8")

/** Runs one round of ops/backup.sh on a folder with a 40-day-old dump, and gives the dumps left. */
function dumpsAfter(pgDump: string) {
  const root = mkdtempSync(join(tmpdir(), "backup-"))
  const [bin, backups] = [join(root, "bin"), join(root, "backups")]
  mkdirSync(bin)
  mkdirSync(backups)
  const program = (name: string, text: string) => writeFileSync(join(bin, name), `#!/bin/sh\n${text}\n`, { mode: 0o755 })
  program("pg_dump", pgDump)
  program("sleep", "exit 9") // ends the script where it would wait for the next round
  const old = join(backups, "cetech_medusa-old.dump")
  writeFileSync(old, "old")
  const then = Date.now() / 1000 - 40 * 86400
  utimesSync(old, then, then)
  writeFileSync(join(root, "backup.sh"), script.replaceAll("/backups", backups))
  const run = spawnSync("sh", [join(root, "backup.sh")], { env: { PATH: `${bin}:${process.env.PATH}`, BACKUP_KEEP_DAYS: "30" }, encoding: "utf8" })
  assert.equal(run.status, 9, run.stderr)
  return readdirSync(backups)
}

test("a good dump removes the dumps past their keep time", () => {
  // The file to write is pg_dump's last argument.
  const left = dumpsAfter('for file; do :; done; echo new > "$file"')
  assert.equal(left.length, 1)
  assert.notEqual(left[0], "cetech_medusa-old.dump")
})

test("a failed dump removes nothing (issue 74)", () => {
  assert.deepEqual(dumpsAfter("exit 1"), ["cetech_medusa-old.dump"])
})
