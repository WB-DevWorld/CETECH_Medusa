import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import MomoPaymentProvider from "./service"

export default ModuleProvider(Modules.PAYMENT, { services: [MomoPaymentProvider] })
