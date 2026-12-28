import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { staffChanges } from "../../../lib/staff-changes"

const PAGE = 50

// GET /admin/staff-changes?offset=&object_id=: who changed what in the admin (CM-049), newest first.
// Reading only: nothing in the admin can change or delete a record.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const offset = Math.max(0, Number.parseInt(String(req.query.offset ?? "0")) || 0)
  const object = typeof req.query.object_id === "string" ? req.query.object_id.trim().slice(0, 100) : ""
  const filter = object ? { object_id: { $like: `%${object.replace(/[\\%_]/g, "\\$&")}%` } } : {}
  const [rows, count] = await staffChanges(req.scope).listAndCountStaffChanges(filter, { order: { created_at: "DESC", id: "DESC" }, skip: offset, take: PAGE })
  const named = (type: string) => [...new Set(rows.filter((r) => r.actor_type === type).map((r) => r.actor_id))]
  const [people, keys] = await Promise.all([
    req.scope.resolve(Modules.USER).listUsers({ id: named("user") }, { select: ["id", "email"], take: PAGE }),
    req.scope.resolve(Modules.API_KEY).listApiKeys({ id: named("api-key") }, { select: ["id", "title"], take: PAGE }),
  ])
  const names = new Map<string, string>([...people.map((p) => [p.id, p.email] as const), ...keys.map((k) => [k.id, `Key: ${k.title}`] as const)])
  res.json({ staff_changes: rows.map((r) => ({ id: r.id, at: r.created_at, who: names.get(r.actor_id) ?? r.actor_id, actor_id: r.actor_id, actor_type: r.actor_type, method: r.method, route: r.route, object_id: r.object_id, status: r.status })), count, offset, limit: PAGE })
}
