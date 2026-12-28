import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { MedusaContainer } from "@medusajs/framework/types"

// The record of what staff change in the admin (CM-049): every /admin request that changes something and
// succeeds, by a person or by a key other than the Commerce Bridge's (its thousands of stock and product
// writes are recorded on its own side). Kept: time, who, method, the address without ids, the ids, status.
// Never kept: what was sent or answered, headers, the query string.
// Written once the answer is handed over, also when nobody is there to receive it. A record that cannot be written is a line in the log, no more.
// This file needs no Medusa, so the tests can run it directly.

export const KEPT_DAYS = 180
export const STAFF_CHANGE = "staff_change"

export type StaffChangeRow = { actor_id: string; actor_type: string; method: string; route: string; object_id: string | null; status: number }
type Service = {
  createStaffChanges(row: StaffChangeRow): Promise<unknown>
  deleteStaffChanges(filter: unknown): Promise<unknown>
  listAndCountStaffChanges(filter: unknown, config: unknown): Promise<[(StaffChangeRow & { id: string; created_at: Date })[], number]>
}
export const staffChanges = (scope: MedusaContainer) => scope.resolve(STAFF_CHANGE) as unknown as Service

/** Rows made before this moment are deleted. */
export const keptSince = (now = Date.now()) => new Date(now - KEPT_DAYS * 24 * 60 * 60_000)

const ID = /^[\w.-]{1,100}$/
const MEDUSA_ID = /^[a-z]+_[0-9A-Z]{26}$/

/** The id of the one thing an answer is about ({ product: { id } }), for something just made. Nothing else is read. */
export function madeId(answer: unknown): string | null {
  if (!answer || typeof answer !== "object") return null
  for (const value of Object.values(answer)) {
    const id = value && typeof value === "object" ? (value as { id?: unknown }).id : undefined
    if (typeof id === "string" && MEDUSA_ID.test(id)) return id
  }
  return null
}

type Facts = { method: string; status: number; auth?: { actor_id?: string; actor_type?: string }; route: unknown; params: Record<string, unknown>; made: string | null }

/** The row for one answered request, or null when there is nothing to record. */
export function changeOf({ method, status, auth, route, params, made }: Facts): StaffChangeRow | null {
  if (["GET", "HEAD", "OPTIONS"].includes(method) || status >= 400) return null
  if (!auth?.actor_id || !auth.actor_type || typeof route !== "string") return null
  const ids = Object.values(params).filter((v): v is string => typeof v === "string" && ID.test(v))
  return { actor_id: auth.actor_id, actor_type: auth.actor_type, method, route, object_id: ids.join(" ") || made, status }
}

// If the database is slow, requests must not pile up behind the record.
const MOST_WAITING = 100
let waiting = 0

/** Called for each /admin request that is not the Bridge's, before it is handled. */
export function recordStaffChange(req: MedusaRequest, res: MedusaResponse): void {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return
  let made: string | null = null
  const json = res.json
  res.json = function (this: MedusaResponse, answer: unknown) {
    made = madeId(answer)
    return json.call(this, answer)
  } as typeof res.json
  // Not on "finish": that never comes when the browser has gone before the answer, and the change is made all the same.
  let ended = false
  const end = res.end
  res.end = function (this: MedusaResponse, ...args: unknown[]) {
    const out = (end as (...a: unknown[]) => unknown).apply(this, args)
    if (!ended) {
      ended = true
      write()
    }
    return out
  } as typeof res.end
  const write = () => {
    const problem = (why: string) => {
      try {
        req.scope.resolve("logger").warn(`staff-changes: one change was not recorded (${why.slice(-200)})`)
      } catch { /* nothing left to tell */ }
    }
    try {
      const { auth_context: auth, route } = req as unknown as { auth_context?: Facts["auth"]; route?: { path?: unknown } }
      const row = changeOf({ method: req.method, status: res.statusCode, auth, route: route?.path, params: req.params, made })
      if (!row) return
      if (waiting >= MOST_WAITING) return problem("the database is behind")
      waiting++
      staffChanges(req.scope).createStaffChanges(row).catch((e: Error) => problem(e.message)).finally(() => { waiting-- })
    } catch (e) {
      problem((e as Error).message)
    }
  }
}
