import { model } from "@medusajs/framework/utils"

// One change made in the admin (CM-049): who, what kind of request, on which item. Never what was
// typed. `created_at` is when. Rows are deleted after 180 days (src/jobs/staff-changes-clean.ts).
const StaffChange = model
  .define("staff_change", {
    id: model.id({ prefix: "schg" }).primaryKey(),
    actor_id: model.text(),
    actor_type: model.text(),
    method: model.text(),
    route: model.text(),
    object_id: model.text().nullable(),
    status: model.number(),
  })
  .indexes([{ on: ["created_at"] }])

export default StaffChange
