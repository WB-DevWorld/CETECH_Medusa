# Payments and Paystack

## Built (VERIFIED in code)

- Provider id `pp_matlao-paystack_paystack`, from `src/modules/matlao-paystack/`: the community plugin `medusa-payment-paystack` 2.1.1 (MIT, read in full on 14 Dec) plus Matlao's checks.
  - Paystack's hosted page; the transaction is verified with Paystack before Medusa makes an order; webhook signature checked by the plugin.
  - The amount and currency Paystack charged must equal the cart's, in pesewas (`checks.ts`).
  - Only Mobile Money and card are offered.
  - The callback must be https (`PAYSTACK_CALLBACK_URL`, Matlao's `/shop/return/` page).
  - Each shop has its own return address and payment label (CM-035), below.
  - Without `PAYSTACK_SECRET_KEY` Paystack is not offered at all.
- The manual "pay later" provider exists only outside production with `MEDUSA_ALLOW_MANUAL_PAYMENT=true`. Matlao's simulated checkouts on staging use it.

- **Manual Mobile Money** (`pp_momo_momo`, CM-033): the shopper pays the shop's MoMo account from their phone, and staff confirm it in the admin. See MANUAL-MOMO.md.

### Each shop's return page and label (CM-035)

| Sales channel | Setting | Label at Paystack (`metadata.source`) |
|---|---|---|
| Matlao shop | `PAYSTACK_CALLBACK_URL` | `matlao-shop` |
| CETECH Next.js shop | `PAYSTACK_CETECH_CALLBACK_URL` | `cetech-shop` |
| A further shop (CM-051) | its part of `PAYSTACK_SHOPS` | its own |
| Matlao plans (CM-032) | `MATLAO_PLANS_RETURN_URL` | `matlao-plan` |

- Medusa reads the shop from the basket's sales channel. Anything the request says about it is overwritten.
- With `PAYSTACK_CETECH_CALLBACK_URL` empty, Paystack is refused in the CETECH shop ("Paystack is not set up for this shop yet"), because Paystack would otherwise send the customer to the account's default page. The same goes for a channel that is no known shop.
- The provider and the paid-without-order check read one list, `paystackShops()` in `src/lib/launch-checks.ts`: the two shops above and those of `PAYSTACK_SHOPS`.
- All shops on this Medusa share one Paystack account and one webhook address of Medusa's. There are no subaccounts or splits. Other systems on the same account keep their own addresses beside it ([Paystack's guide](https://paystack.com/docs/payments/webhooks/), read 27 Dec): add, never replace.
- **One account has one secret key for every shop on it**, in each mode. Renewing it for one stops payments in all the others until they have the new key. Tell every team on the account first.

### A further shop, by a setting (CM-051)

`PAYSTACK_SHOPS`, on one line. In Dokploy, keep the single quotes. `new-shop.ts` prints a shop's part ([the steps](MULTI-COMPANY-AND-SALES-CHANNELS.md#a-new-shop-cm-051)):

```
PAYSTACK_SHOPS='[{"channel":"sc_...","label":"brand-shop","return_url":"https://..."}]'
```

- **`channel` is the sales channel's id, not its name.** Staff can rename a channel in Admin, and two channels may have one name; neither may send customers to another shop's page. So the value differs between staging and production. Matlao and CETECH stay found by name, as before; don't list their channels here.
- `label` is small letters, digits and dashes, and belongs to one shop. **Don't change it later:** the paid-without-order check would no longer know older payments. For the same reason, leave a closed shop in the list for two days after its last payment.
- A wrong value stops the server at its start, with the reason: not JSON, a channel or label given twice, a label of the shops above, a part that is missing or unknown, an address that is not https (on production also a staging or local one). It can't see that an id belongs to no channel; that shop is then simply refused. `new-shop.ts` says whether the server has the shop.
- **Try the value first.** Any script refuses a wrong value in the same way and leaves the running server alone. In the `medusa` container: `PAYSTACK_SHOPS='[...]' SHOP_NAME="..." COMPANY_CODE=... /srv/node_modules/.bin/medusa exec ./src/scripts/new-shop.js`. This matters most on staging: it has one server, and a deploy stops the old one before the new one starts. On production deploy one server at a time; when the first refuses to start, the other two go on serving.
- Tell the shop's team to open only when all three production servers have the setting. Until then some of its payments are refused.

## Not done

1. ~~A real Paystack test charge~~ **Done on staging, 18 Dec:** Matlao's staging orders 2, 3, 10 and 13 were paid with Paystack test cards and captured. No live charge has ever run.
2. ~~Webhook URL for the new staging host~~ **Done, 18 Dec** (test mode). The live one is set at launch ([PRODUCTION-LAUNCH-RUNBOOK.md](PRODUCTION-LAUNCH-RUNBOOK.md)).
3. ~~Split payments to company subaccounts~~ **Not needed (CM-024, 20 Dec):** Consolidated Businesses sells every online order, so one Paystack account takes every payment, unsplit. Do not build subaccount splits. The owner confirmed (21 Dec) one account for both storefronts; whose account it is and its details are to follow.
4. **Live keys**: only with the owner's typed approval, after staging passes end to end.
5. **Refunds** through Paystack when a return is accepted.
6. Matlao's **plans** through Medusa are built and off (CM-032, [MATLAO-PLAN-PAYMENTS.md](MATLAO-PLAN-PAYMENTS.md)); Matlao's side is merged, off. Wallet top-ups, bookings, Data & Intelligence plans and Promote are still paid in Matlao's own billing (not decided).

## Rules

- Never hold sellers' money (prepaid / split at charge; Bank of Ghana merchant-funds rule raised in the Matlao project). This is about third-party marketplace sellers; for the shop, Consolidated Businesses is the seller (merchant of record) and buys from the businesses inside ERPNext (CM-024).
- Delivery is priced before payment (Ghana Act 772).
- The owner types every key.
