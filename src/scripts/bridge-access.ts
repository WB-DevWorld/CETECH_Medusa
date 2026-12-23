import type { ExecArgs } from "@medusajs/framework/types"
import { ensureBridgeUser, liveBridgeKeys, newBridgeKey } from "../lib/bridge-keys"

/**
 * Makes the Commerce Bridge's own admin user and its secret API key (see ../lib/bridge-access.ts).
 * The same can be done in Medusa Admin: Settings, Commerce Bridge.
 *
 *   pnpm exec medusa exec ./src/scripts/bridge-access.ts
 *
 * - The user has no password, so nobody can sign in to the dashboard as it. It is marked in its
 *   metadata, and every request it makes is held to the Bridge's allow-list.
 * - A secret key is made for it only when it has none. The key is printed ONCE, on the line that
 *   starts BRIDGE_SECRET_KEY=. The owner types it into the Bridge's Store Connection; it is not
 *   kept anywhere else. Medusa keeps only a hash of it.
 * - BRIDGE_NEW_KEY=yes makes a further key (to replace a lost one). Revoke the old one once the
 *   Bridge works with the new one.
 * - Running it again changes nothing else.
 */
export default async function bridgeAccess({ container }: ExecArgs) {
  const { user, made } = await ensureBridgeUser(container)
  console.log(made ? `Made the Commerce Bridge's admin user (${user.id}). It has no password and cannot sign in.` : `The Commerce Bridge's admin user is there (${user.id}).`)

  const live = await liveBridgeKeys(container, user.id)
  if (live.length && process.env.BRIDGE_NEW_KEY !== "yes") {
    console.log(`It has ${live.length} live secret key(s): ${live.map((k) => k.redacted).join(", ")}. No new key made.`)
    console.log("To make another (for example, if the old one was lost), run again with BRIDGE_NEW_KEY=yes.")
    return
  }
  const { token } = await newBridgeKey(container)
  console.log("New secret key for the Commerce Bridge. It is shown only now; type it into the Bridge's Store Connection:")
  console.log(`BRIDGE_SECRET_KEY=${token}`)
  if (live.length) console.log(`Revoke the older key(s) ${live.map((k) => k.redacted).join(", ")} once the Bridge works with this one.`)
}
