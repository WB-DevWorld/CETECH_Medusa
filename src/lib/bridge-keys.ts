import type { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { BRIDGE_KEY_TITLE, BRIDGE_METADATA_FLAG, BRIDGE_USER_EMAIL, isBridgeKey, isBridgeUser } from "./bridge-access"

// Making and revoking the Commerce Bridge's key, shared by the script
// (src/scripts/bridge-access.ts) and the admin page (Settings, Commerce Bridge).
// A key is always made FOR the Bridge's own user, never for the person pressing the button,
// so the allow-list in ./bridge-access.ts always holds it.

export type BridgeKeyView = { id: string; redacted: string; created_at: unknown; last_used_at: unknown }

const view = (k: any): BridgeKeyView => ({ id: k.id, redacted: k.redacted, created_at: k.created_at ?? null, last_used_at: k.last_used_at ?? null })

/** The Bridge's admin user, made (with no password, so nobody can sign in as it) or marked if needed. */
export async function ensureBridgeUser(container: MedusaContainer): Promise<{ user: any; made: boolean }> {
  const users = container.resolve(Modules.USER)
  const [user] = await users.listUsers({ email: BRIDGE_USER_EMAIL })
  if (!user) {
    const made = await users.createUsers({ email: BRIDGE_USER_EMAIL, first_name: "Commerce", last_name: "Bridge", metadata: { [BRIDGE_METADATA_FLAG]: true } })
    return { user: made, made: true }
  }
  if (!isBridgeUser(user)) {
    return { user: await users.updateUsers({ id: user.id, metadata: { ...(user.metadata ?? {}), [BRIDGE_METADATA_FLAG]: true } }), made: false }
  }
  return { user, made: false }
}

export async function findBridgeUser(container: MedusaContainer): Promise<any | null> {
  const [user] = await container.resolve(Modules.USER).listUsers({ email: BRIDGE_USER_EMAIL })
  return user && isBridgeUser(user) ? user : null
}

/** The Bridge's live (not revoked) secret keys: made for its user, or titled for it. */
export async function liveBridgeKeys(container: MedusaContainer, bridgeUserId?: string | null): Promise<BridgeKeyView[]> {
  const keys = await container.resolve(Modules.API_KEY).listApiKeys({ type: "secret" })
  const now = Date.now()
  return keys
    .filter((k: any) => !k.revoked_at || new Date(k.revoked_at).getTime() > now)
    .filter((k: any) => (bridgeUserId && k.created_by === bridgeUserId) || isBridgeKey(k, null))
    .map(view)
}

/** A new key for the Bridge's user. The token is in the answer only now; Medusa keeps a hash. */
export async function newBridgeKey(container: MedusaContainer): Promise<{ key: BridgeKeyView; token: string; userMade: boolean }> {
  const { user, made } = await ensureBridgeUser(container)
  const key: any = await container.resolve(Modules.API_KEY).createApiKeys({ title: BRIDGE_KEY_TITLE, type: "secret", created_by: user.id })
  return { key: view(key), token: key.token, userMade: made }
}

/** Revoke one of the Bridge's keys at once. Refuses any other key. */
export async function revokeBridgeKey(container: MedusaContainer, keyId: string, revokedBy: string): Promise<BridgeKeyView | null> {
  const user = await findBridgeUser(container)
  const live = await liveBridgeKeys(container, user?.id)
  if (!live.some((k) => k.id === keyId)) return null
  const revoked: any = await container.resolve(Modules.API_KEY).revoke(keyId, { revoked_by: revokedBy })
  return view(revoked)
}
