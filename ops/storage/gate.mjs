// The gate every removal would have to pass (docs/operations/STORAGE.md). It is built and tested before any
// clean-up exists: nothing in this repository gives it a way to remove something, so it can't run yet.
// It asks again just before each single removal, because the server moves on while a list gets old.
import { open, unlink } from "node:fs/promises"
import { classify } from "./classify.mjs"

/** One clean-up at a time on a server. A lock that a crashed run left stays until somebody has looked. */
export async function takeLock(path) {
  let file
  try {
    file = await open(path, "wx")
  } catch (e) {
    if (e.code === "EEXIST") throw new Error("another clean-up runs, or one stopped half-way: look at its log before removing the lock")
    throw e
  }
  await file.writeFile(new Date().toISOString())
  await file.close()
  return () => unlink(path)
}

/** Why this one item may not go, or null. `fresh` is a snapshot taken a moment ago. */
export function refusal(id, fresh, policy, approval, now) {
  if (!approval?.by || !Array.isArray(approval.ids) || !(approval.until > now)) return "nobody has approved this list, or the approval is over"
  if (!approval.ids.includes(id)) return "not in the approved list"
  const item = classify(fresh, policy, now).find((i) => i.kind === "image" && i.id === id)
  if (!item) return "it is no longer an image on this server"
  return item.action === "candidate" ? null : item.reason
}

/**
 * Goes through an approved list, one at a time. It needs, from whoever runs it:
 *   snapshot()     what is on the server now;
 *   remove(id)     Docker's own `image rm` WITHOUT force, so that Docker refuses too if something uses it;
 *   audit(entry)   keeps one line, for good. If it can't, nothing is removed;
 *   busy()         why now is not the time (a release runs), or null. A build that runs shows in the snapshot;
 *   signal         stops it between two removals; what is done is on the record, what is left stays.
 * `dryRun` is on unless it is switched off by name.
 */
export async function runCleanup({ approval, policy, snapshot, remove, audit, busy, lockPath, signal, dryRun = true, most = 20, clock = Date.now }) {
  const release = await takeLock(lockPath)
  const result = { removed: [], kept: [], stopped: null }
  try {
    for (const id of approval?.ids ?? []) {
      if (signal?.aborted) { result.stopped = "asked to stop"; break }
      if (result.removed.length >= most) { result.stopped = `${most} in one run is the most`; break }
      const wait = await busy()
      if (wait) { result.stopped = wait; break }
      const fresh = await snapshot()
      if (fresh.buildCache.some((b) => b.InUse)) { result.stopped = "a build runs"; break }
      const why = refusal(id, fresh, policy, approval, clock())
      const entry = { at: new Date(clock()).toISOString(), id, by: approval?.by ?? null, dryRun }
      if (why) {
        await audit({ ...entry, step: "kept", why })
        result.kept.push({ id, why })
        continue
      }
      await audit({ ...entry, step: dryRun ? "would remove" : "removing" })
      if (dryRun) { result.removed.push(id); continue }
      try {
        await remove(id)
      } catch (e) {
        // Docker's refusal is an answer, not something to push through.
        await audit({ ...entry, step: "kept", why: `Docker refused: ${e.message}` })
        result.kept.push({ id, why: `Docker refused: ${e.message}` })
        continue
      }
      // Counted first: if the next line fails, the run ends and "removing" above still tells what happened.
      result.removed.push(id)
      await audit({ ...entry, step: "removed" })
    }
    if (result.stopped) await audit({ at: new Date(clock()).toISOString(), step: "stopped", why: result.stopped })
  } finally {
    await release()
  }
  return result
}
