import { Module } from "@medusajs/framework/utils"
import StoreCoreModuleService from "./service"

export const STORE_CORE_MODULE = "store_core"

export default Module(STORE_CORE_MODULE, { service: StoreCoreModuleService })
