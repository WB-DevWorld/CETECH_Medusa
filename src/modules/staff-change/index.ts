import { Module } from "@medusajs/framework/utils"
import StaffChangeModuleService from "./service"

export const STAFF_CHANGE_MODULE = "staff_change"

export default Module(STAFF_CHANGE_MODULE, { service: StaffChangeModuleService })
