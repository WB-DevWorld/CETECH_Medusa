import { MedusaService } from "@medusajs/framework/utils"
import StoreCore from "./models/store-core"

class StoreCoreModuleService extends MedusaService({ StoreCore }) {}

export default StoreCoreModuleService
