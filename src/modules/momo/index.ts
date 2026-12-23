import { Module } from "@medusajs/framework/utils"
import MomoModuleService from "./service"

export const MOMO_MODULE = "momo"

export default Module(MOMO_MODULE, { service: MomoModuleService })
