import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import GhanaTaxProvider from "./service"

export default ModuleProvider(Modules.TAX, { services: [GhanaTaxProvider] })
