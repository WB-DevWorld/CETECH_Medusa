import PaystackPaymentProcessor from "medusa-payment-paystack/dist/services/paystack-payment-processor"
import { getPaystackAmount } from "medusa-payment-paystack/dist/utils/amount"
import { MedusaError, PaymentSessionStatus } from "@medusajs/framework/utils"
import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  RefundPaymentInput,
  RefundPaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
} from "@medusajs/framework/types"
import { PLAN_PURPOSE } from "../../lib/matlao-plans"
import type { PaystackShop } from "../../lib/launch-checks"
import { paystackSplit, take } from "../../lib/paystack-division"
import { storeSource } from "../../lib/paystack-reconcile"
import { CHANNELS, chargeMatches, emailRefused, keyMode, knownRefunds, safeCallback, toSubunit, unknownRefund, type PaystackMode } from "./checks"

type Options = { secret_key: string; callback_url?: string; cetech_callback_url?: string; plans_callback_url?: string; shops?: PaystackShop[]; disable_retries?: boolean; debug?: boolean }
type PaystackApi = { requestPaystackAPI(request: { path: string; method: string; body?: unknown; query?: Record<string, unknown> }): Promise<{ status: boolean; message?: string; data: any }> }

type Call = { url?: string; method?: string; timeout?: number }
type AxiosLike = { defaults: { timeout?: number }; interceptors: { request: { use(change: (call: Call) => Call): unknown } } }

const AGAIN = "This payment has to begin again"
const PAYSTACK_WAIT_MS = 15_000
const PAYSTACK_REFUND_WAIT_MS = 60_000

/**
 * Paystack for CETECH's shop (M-117). The maintained community provider
 * (medusa-payment-paystack 2.1.1, reviewed 14 Dec 2026) does the Paystack calls,
 * webhooks and refunds. Matlao adds seven things it lacks:
 * - it records the exact pesewas and currency each session asked for, and a paid
 *   transaction for any other amount or currency is refused, not captured;
 * - a declined try leaves the payment open, so a later good one on the same page makes the order (CM-061);
 * - a call that Paystack does not answer ends after 15 seconds (CM-061);
 * - a refund that Paystack has made already, but whose answer was lost, is written down and not made again (CM-068);
 * - a payment in a store of the storefront platform is divided (CM-069, src/lib/paystack-division.ts);
 * - the hosted page offers MoMo and card only;
 * - the shopper returns to the shop they bought from (CM-035), not to Paystack's default: Matlao's
 *   (callback_url), CETECH's own (cetech_callback_url) or that of a shop in PAYSTACK_SHOPS (CM-051).
 *   A member paying for a Matlao plan (CM-032) returns to Matlao's plans page (plans_callback_url). Every address is a
 *   server setting, and the shop comes from the basket's sales channel (src/api/middlewares.ts), never from the request.
 */
class MatlaoPaystackService extends PaystackPaymentProcessor {
  static identifier = "matlao-paystack"
  /** Each shop's label and its return address. */
  private readonly shopCallbackUrls: Map<string, string | undefined>
  private readonly plansCallbackUrl: string | undefined
  private readonly mode: PaystackMode | null

  constructor(cradle: Record<string, unknown>, options: Options) {
    super(cradle, options)
    this.shopCallbackUrls = new Map((options.shops ?? []).map((s) => [s.source, safeCallback(s.returnUrl)]))
    this.shopCallbackUrls.set("matlao-shop", safeCallback(options.callback_url))
    this.shopCallbackUrls.set("cetech-shop", safeCallback(options.cetech_callback_url))
    // The provider waits for Paystack without an end, and a basket stays locked meanwhile. All tries together get this long.
    const http = (this as unknown as { paystack: { axiosInstance: AxiosLike } }).paystack.axiosInstance
    http.defaults.timeout = PAYSTACK_WAIT_MS
    // A refund is asked once only: the provider repeats it after a cut connection, and Paystack may have made the first one.
    // It also waits longer, because an answer that is given up on leaves a refund that Medusa does not know.
    http.interceptors.request.use((call) => call.url === "/refund" && call.method?.toLowerCase() === "post" ? { ...call, timeout: PAYSTACK_REFUND_WAIT_MS, "axios-retry": { retries: 0 } } : call)
    this.plansCallbackUrl = safeCallback(options.plans_callback_url)
    this.mode = keyMode(options.secret_key)
  }

  private api(): PaystackApi {
    return (this as unknown as { paystack: PaystackApi }).paystack
  }

  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    const { data, amount, currency_code } = input
    const { email, session_id, purpose, matlao_invoice, shop: asked, division: ticket } = (data ?? {}) as { division?: unknown; email?: string; session_id?: string; purpose?: string; matlao_invoice?: string; shop?: string | null }
    const plan = purpose === PLAN_PURPOSE
    if (!email) throw new MedusaError(MedusaError.Types.INVALID_DATA, "An email address is needed to pay with Paystack")
    // No shop at all: started inside Medusa, not by a storefront. Null: a channel that is no Paystack shop.
    const shop = asked === undefined ? "matlao-shop" : asked && this.shopCallbackUrls.has(asked) ? asked : null
    const subunit = toSubunit(amount)
    const going = plan || ticket === undefined ? null : take(String(ticket))
    // Never the whole amount to our own account by mistake, and never a division of another amount.
    if (!plan && ticket !== undefined && going?.total !== subunit) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, AGAIN)
    const source = going ? storeSource(going.label) : shop
    const callbackUrl = going ? safeCallback(going.returnTo) : plan ? this.plansCallbackUrl : shop ? this.shopCallbackUrls.get(shop) : undefined
    // Without its own address Paystack would send the shopper to the account's default page: another shop's.
    if (!plan && (!source || (source !== "matlao-shop" && !callbackUrl))) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Paystack is not set up for this shop yet")
    }
    const currency = String(currency_code).toUpperCase()
    const result = await this.api().requestPaystackAPI({
      path: "/transaction/initialize",
      method: "POST",
      body: {
        amount: subunit,
        email,
        currency,
        channels: CHANNELS,
        callback_url: callbackUrl,
        metadata: JSON.stringify(plan ? { session_id, source: PLAN_PURPOSE, matlao_invoice } : { session_id, source }),
        ...(going ? paystackSplit(going, currency, String(session_id)) : {}),
      },
    }).catch((error: unknown) => {
      if (emailRefused(error)) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Paystack does not accept this email address. Please check it.")
      throw error
    })
    if (!result?.status) throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, `Paystack did not start the payment: ${result?.message ?? "no answer"}`)
    return {
      id: result.data.reference,
      status: PaymentSessionStatus.PENDING,
      data: {
        paystackTxRef: result.data.reference,
        paystackTxAccessCode: result.data.access_code,
        paystackTxAuthorizationUrl: result.data.authorization_url,
        matlaoAmount: subunit,
        matlaoCurrency: currency,
        matlaoMode: this.mode,
        session_id,
        ...(plan ? {} : { shop: source }),
        ...(going ? { divided: true } : {}),
      },
    }
  }

  async updatePayment(input: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    // Another amount needs another division, and only the request that begins a payment gets one.
    if (input.data?.divided) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, AGAIN)
    const session = await this.initiatePayment(input as unknown as InitiatePaymentInput)
    return { data: session.data, status: session.status }
  }

  async authorizePayment(input: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const result = await super.authorizePayment(input)
    // CM-061: a declined try is not the end, because the shopper can still pay on the same Paystack page.
    // Medusa never completes a basket whose payment session is in `error`, so that money would have no order.
    if (result.status === PaymentSessionStatus.ERROR) return { ...result, status: PaymentSessionStatus.PENDING }
    if (result.status !== PaymentSessionStatus.CAPTURED && result.status !== PaymentSessionStatus.AUTHORIZED) return result
    const tx = (result.data?.paystackTxData ?? {}) as Record<string, unknown>
    const check = chargeMatches(input.data as Record<string, unknown>, tx)
    if (!check.ok) {
      return { status: PaymentSessionStatus.ERROR, data: { ...result.data, matlaoRefused: check.reason } }
    }
    return result
  }

  /** Looks at Paystack first (CM-068). If Paystack can't say which refunds it has, none is asked for. */
  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentOutput> {
    const known = knownRefunds(input.data)
    const transaction = input.data?.paystackTxId
    if (transaction) {
      const { data } = await this.api().requestPaystackAPI({ path: "/refund", method: "GET", query: { transaction, perPage: 100 } })
      if (!Array.isArray(data)) throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, "Paystack did not say which refunds it has made")
      const made = unknownRefund(data, { transaction, amount: getPaystackAmount(input.amount), known })
      if (made) return { data: { ...input.data, paystackTxData: made, matlaoRefunds: [...known, String(made.id)] } }
    }
    const result = await super.refundPayment(input)
    const id = (result.data?.paystackTxData as { id?: unknown } | undefined)?.id
    return { ...result, data: { ...result.data, matlaoRefunds: id ? [...known, String(id)] : known } }
  }
}

export default MatlaoPaystackService
