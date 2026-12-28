import { Module } from "@medusajs/framework/utils"
import OutgoingModuleService from "./service"

export const OUTGOING_MODULE = "outgoing"

export default Module(OUTGOING_MODULE, { service: OutgoingModuleService })
