import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import ShopSignInProvider from "./service"

export default ModuleProvider(Modules.AUTH, { services: [ShopSignInProvider] })
