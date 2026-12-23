import { MedusaService } from "@medusajs/framework/utils"
import MomoPayment from "./models/momo-payment"

class MomoModuleService extends MedusaService({ MomoPayment }) {}

export default MomoModuleService
