import type { AuthenticationInput, AuthenticationResponse, AuthIdentityProviderService } from "@medusajs/framework/types"
import { AbstractAuthModuleProvider, MedusaError } from "@medusajs/framework/utils"
import { parseShopKeys, readNote, type ShopKeys } from "../../lib/shop-sign-in"

/**
 * Customers who signed in to a shop with AccessLobby (CM-036): POST /auth/customer/shop with the
 * shop's signed note. The person's AccessLobby ID is the identity, never the email.
 */
export default class ShopSignInProvider extends AbstractAuthModuleProvider {
  static identifier = "shop-sign-in"
  static DISPLAY_NAME = "Shop sign-in"
  private readonly keys: ShopKeys

  constructor(_container: Record<string, unknown>, options: { keys: string }) {
    // @ts-ignore Medusa's own providers do the same
    super(...arguments)
    this.keys = parseShopKeys(options.keys)
  }

  async authenticate(data: AuthenticationInput, identities: AuthIdentityProviderService): Promise<AuthenticationResponse> {
    // Only customers, whatever the settings say.
    const actor = (data as { actor_type?: string }).actor_type // passed by the route, missing from the type
    const note = (data.body as { note?: unknown } | undefined)?.note
    const found = actor === "customer" ? readNote(note, this.keys) : null
    if (!found) return { success: false, error: "This sign-in could not be checked" }

    const known = await this.find(found.person, identities)
    if (known) return { success: true, authIdentity: known }
    try {
      return { success: true, authIdentity: await identities.create({ entity_id: found.person }) }
    } catch (error) {
      // Two first visits at once: the other one made the record.
      const made = await this.find(found.person, identities)
      if (!made) throw error
      return { success: true, authIdentity: made }
    }
  }

  async register(): Promise<AuthenticationResponse> {
    return { success: false, error: "Accounts are made in AccessLobby" }
  }

  private async find(person: string, identities: AuthIdentityProviderService) {
    try {
      return await identities.retrieve({ entity_id: person })
    } catch (error) {
      if ((error as MedusaError).type === MedusaError.Types.NOT_FOUND) return null
      throw error
    }
  }
}
