import type { ExecArgs } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { BRIDGE_KEY_TITLE, BRIDGE_METADATA_FLAG, BRIDGE_USER_EMAIL, isBridgeUser } from "../lib/bridge-access"

/**
 * Makes the Commerce Bridge's own admin user and its secret API key (see ../lib/bridge-access.ts).
 *
 *   pnpm exec medusa exec ./src/scripts/bridge-access.ts
 *
 * - The user has no password, so nobody can sign in to the dashboard as it. It is marked in its
 *   metadata, and every request it makes is held to the Bridge's allow-list.
 * - A secret key is made for it only when it has none. The key is printed ONCE, on the line that
 *   starts BRIDGE_SECRET_KEY=. The owner types it into the Bridge's Store Connection; it is not
 *   kept anywhere else. Medusa keeps only a hash of it.
 * - BRIDGE_NEW_KEY=yes makes a further key (to replace a lost one). Revoke the old one in the
 *   dashboard (Settings, Secret API Keys) once the Bridge works with the new one.
 * - Running it again changes nothing else.
 */
export default async function bridgeAccess({ container }: ExecArgs) {
  const users = container.resolve(Modules.USER)
  const keys = container.resolve(Modules.API_KEY)

  let [user] = await users.listUsers({ email: BRIDGE_USER_EMAIL })
  if (!user) {
    user = await users.createUsers({
      email: BRIDGE_USER_EMAIL,
      first_name: "Commerce",
      last_name: "Bridge",
      metadata: { [BRIDGE_METADATA_FLAG]: true },
    })
    console.log(`Made the Commerce Bridge's admin user (${user.id}). It has no password and cannot sign in.`)
  } else if (!isBridgeUser(user)) {
    user = await users.updateUsers({ id: user.id, metadata: { ...(user.metadata ?? {}), [BRIDGE_METADATA_FLAG]: true } })
    console.log(`Marked ${user.id} as the Commerce Bridge's admin user.`)
  } else {
    console.log(`The Commerce Bridge's admin user is there (${user.id}).`)
  }

  const live = (await keys.listApiKeys({ type: "secret" })).filter((k) => k.created_by === user.id && !k.revoked_at)
  if (live.length && process.env.BRIDGE_NEW_KEY !== "yes") {
    console.log(`It has ${live.length} live secret key(s): ${live.map((k) => k.redacted).join(", ")}. No new key made.`)
    console.log("To make another (for example, if the old one was lost), run again with BRIDGE_NEW_KEY=yes.")
    return
  }
  const key = await keys.createApiKeys({ title: BRIDGE_KEY_TITLE, type: "secret", created_by: user.id })
  console.log("New secret key for the Commerce Bridge. It is shown only now; type it into the Bridge's Store Connection:")
  console.log(`BRIDGE_SECRET_KEY=${key.token}`)
  if (live.length) console.log(`Revoke the older key(s) ${live.map((k) => k.redacted).join(", ")} once the Bridge works with this one.`)
}
