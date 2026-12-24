# Payments and Paystack

## Built (VERIFIED in code)

- Provider id `paystack`, from `src/modules/matlao-paystack/`: the community plugin `medusa-payment-paystack` 2.1.1 (MIT, read in full on 14 Dec) plus Matlao's checks.
  - Paystack's hosted page; the transaction is verified with Paystack before Medusa makes an order; webhook signature checked by the plugin.
  - The amount and currency Paystack charged must equal the cart's, in pesewas (`checks.ts`).
  - Only Mobile Money and card are offered.
  - The callback must be https (`PAYSTACK_CALLBACK_URL`, Matlao's `/shop/return/` page).
  - Without `PAYSTACK_SECRET_KEY` Paystack is not offered at all.
- The manual "pay later" provider exists only outside production with `MEDUSA_ALLOW_MANUAL_PAYMENT=true`. Matlao's simulated checkouts on staging use it.

- **Manual Mobile Money** (`pp_momo_momo`, CM-033): the shopper pays the shop's MoMo account from their phone, and staff confirm it in the admin. See MANUAL-MOMO.md.

## Not done

1. ~~A real Paystack test charge~~ **Done on staging, 18 Dec:** Matlao's staging orders 2, 3, 10 and 13 were paid with Paystack test cards and captured. No live charge has ever run.
2. ~~Webhook URL for the new staging host~~ **Done, 18 Dec** (test mode). The live one is set at launch ([PRODUCTION-LAUNCH-RUNBOOK.md](PRODUCTION-LAUNCH-RUNBOOK.md)).
3. ~~Split payments to company subaccounts~~ **Not needed (CM-024, 20 Dec):** Consolidated Businesses sells every online order, so one Paystack account takes every payment, unsplit. Do not build subaccount splits. The owner confirmed (21 Dec) one account for both storefronts; whose account it is and its details are to follow.
4. **Live keys**: only with the owner's typed approval, after staging passes end to end.
5. **Refunds** through Paystack when a return is accepted.
6. Matlao's **plans** through Medusa are built and off (CM-032, [MATLAO-PLAN-PAYMENTS.md](MATLAO-PLAN-PAYMENTS.md)); Matlao's side is not built. Wallet top-ups, bookings, Data & Intelligence plans and Promote are still paid in Matlao's own billing (not decided).

## Rules

- Never hold sellers' money (prepaid / split at charge; Bank of Ghana merchant-funds rule raised in the Matlao project). This is about third-party marketplace sellers; for the shop, Consolidated Businesses is the seller (merchant of record) and buys from the businesses inside ERPNext (CM-024).
- Delivery is priced before payment (Ghana Act 772).
- The owner types every key.
