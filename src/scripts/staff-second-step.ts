import type { ExecArgs } from "@medusajs/framework/types"
import { staffDb, staffSignIns } from "../lib/staff-sign-ins"

/**
 * Staff's second sign-in step (CM-067, docs/handover/STAFF-SECOND-STEP.md): who has it, and the way back in for
 * somebody who lost both their phone and their recovery codes. In the `medusa` container's terminal:
 *
 *   cd /srv/.medusa/server && /srv/node_modules/.bin/medusa exec ./src/scripts/staff-second-step.js
 *
 * - Without settings it only reads, and lists each person with on or off.
 * - RESET=<their email> switches it off for that one person and ends their recovery codes. They then sign in with
 *   their password and switch it on again with the new phone. Make sure first that it is really them who asks:
 *   call them on a number you already have.
 */
export default async function staffSecondStep({ container }: ExecArgs) {
  const staff = await staffSignIns(container)
  const reset = process.env.RESET?.trim().toLowerCase()
  if (!reset) {
    for (const person of staff) console.log(`${person.second_step ? "on " : "OFF"}  ${person.email}`)
    const off = staff.filter((p) => !p.second_step).length
    console.log(off ? `${off} of ${staff.length} staff sign in with a password alone.` : "Everybody has a second step. STAFF_SECOND_STEP=required is safe to set.")
    return
  }
  const person = staff.find((p) => p.email.toLowerCase() === reset)
  if (!person?.sign_in) throw new Error("No staff member with a sign-in has the email given in RESET. Nothing was changed")
  if (!person.second_step) return void console.log("That person has no second step switched on. Nothing was changed.")
  // Not Medusa's own way to switch it off: that asks for the very code this person no longer has.
  await staffDb(container).raw(`
    with off as (update auth_mfa_factor set status = 'disabled', updated_at = now() where auth_identity_id = ? and status <> 'disabled')
    delete from auth_mfa_recovery_code where auth_identity_id = ?`, [person.sign_in, person.sign_in])
  console.log("Switched off for that person. They sign in with their password, then switch it on again in their profile.")
}
