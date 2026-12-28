import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Text } from "@medusajs/ui"

/**
 * On the sign-in page (CM-067): with STAFF_SECOND_STEP=required, somebody without the second step gets Admin's
 * bare "Access Denied" everywhere except on their profile. This says where to go.
 */
const SignInHelp = () => (
  <Text size="small" className="text-ui-fg-subtle mt-4 text-center">
    Does Medusa say &quot;Access Denied&quot; after you sign in? Open Settings, then Profile, and enable two-factor
    authentication. Then sign out and sign in again with the code from your phone.
  </Text>
)

export const config = defineWidgetConfig({ zone: "login.after" })

export default SignInHelp
