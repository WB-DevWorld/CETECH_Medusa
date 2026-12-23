import { Module } from "@medusajs/framework/utils"
import MatlaoPlanPaymentService from "./service"

export const PLAN_PAYMENT_MODULE = "matlaoPlanPayment"

export default Module(PLAN_PAYMENT_MODULE, { service: MatlaoPlanPaymentService })
