import crypto from "node:crypto"
import { AbstractPaymentProvider, PaymentActions, PaymentSessionStatus } from "@medusajs/framework/utils"

/**
 * Manual Mobile Money (CM-032), provider id pp_momo_momo. Like Medusa's own manual provider, a
 * payment is authorised at checkout so the order is placed and its stock held; no money has been
 * checked yet. Staff capture it from MoMo payments in the admin once the transfer is in the
 * account, or reject it and the order is cancelled. A refund is sent by hand from the MoMo
 * account; Medusa records it.
 */
class MomoPaymentProvider extends AbstractPaymentProvider<Record<string, never>> {
  static identifier = "momo"

  constructor(cradle: Record<string, unknown>, config: Record<string, never> = {}) {
    super(cradle, config)
  }

  async initiatePayment(): Promise<any> {
    return { id: crypto.randomUUID(), data: { method: "momo_manual" } }
  }
  async authorizePayment(input: any): Promise<any> {
    return { data: { ...(input?.data ?? {}), method: "momo_manual" }, status: PaymentSessionStatus.AUTHORIZED }
  }
  async getPaymentStatus(): Promise<any> {
    return { status: PaymentSessionStatus.AUTHORIZED }
  }
  async retrievePayment(input: any): Promise<any> {
    return { data: input?.data ?? {} }
  }
  async updatePayment(input: any): Promise<any> {
    return { data: input?.data ?? {} }
  }
  async deletePayment(input: any): Promise<any> {
    return { data: input?.data ?? {} }
  }
  async capturePayment(input: any): Promise<any> {
    return { data: { ...(input?.data ?? {}), confirmed_by_staff: true } }
  }
  async cancelPayment(input: any): Promise<any> {
    return { data: input?.data ?? {} }
  }
  async refundPayment(input: any): Promise<any> {
    return { data: { ...(input?.data ?? {}), refund_sent_by_hand: true } }
  }
  async getWebhookActionAndData(): Promise<any> {
    return { action: PaymentActions.NOT_SUPPORTED }
  }
}

export default MomoPaymentProvider
