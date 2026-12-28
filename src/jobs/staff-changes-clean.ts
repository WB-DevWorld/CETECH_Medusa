import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { KEPT_DAYS, keptSince, staffChanges } from "../lib/staff-changes"

// CM-049: every night, deletes the records of staff changes that are older than 180 days.
export default async function staffChangesClean(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    await staffChanges(container).deleteStaffChanges({ created_at: { $lt: keptSince() } })
    logger.info(`staff-changes: records older than ${KEPT_DAYS} days are deleted`)
  } catch (e) {
    logger.warn(`staff-changes: could not delete old records (${(e as Error).message})`)
  }
}

export const config = { name: "staff-changes-clean", schedule: "20 3 * * *" }
