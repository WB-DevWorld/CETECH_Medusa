import { MedusaService } from "@medusajs/framework/utils"
import StaffChange from "./models/staff-change"

class StaffChangeModuleService extends MedusaService({ StaffChange }) {}

export default StaffChangeModuleService
