# Technical decisions and how they turned out

The register is [DECISION-REGISTER.md](../handover/DECISION-REGISTER.md); it is the authority. This page adds what a register does not hold: the reason in one line, the alternative, and what we think now. "So far" is judged on 24 Dec 2026, before the launch.

| Decision | Why | What was not chosen | So far |
|---|---|---|---|
| Medusa as the selling core (M-113, M-117) | Baskets, stock holds and payment are hard to write safely | Building it inside Matlao | Right. Needed three guards of our own: channel, keys, paid-without-order |
| No fork, extend by modules and hooks | Updates stay possible | Changing Medusa's code | Right. The held update built and passed the test checkout with no change to our code ([PR 27](https://github.com/WB-DevWorld/CETECH_Medusa/pull/27)) |
| Its own repository and team | It serves more than one shop | Staying in Matlao's repository | Right. The cost is a contract to maintain |
| ERPNext owns stock and tax, the PIM owns products, Medusa owns baskets and orders | One owner for each fact | Copying and syncing both ways | Right. The price is waiting for the Bridge |
| Wrap the community Paystack plugin | It works, but did not compare amount and currency | Writing our own, or trusting it | Right. Each shop has its own return page and label since CM-035 |
| Prices include tax; tax calculated once per order | The price shown is the price paid, and lines always add up | Rounding on each line | Right |
| Limited Bridge user and address list (CM-015) | Free Medusa has no limited keys | A full admin key | Right. A new Bridge need means a change here, on purpose |
| One company sells, owners are labels (CM-024, CM-025) | One receipt, one payment, one set of books | Split payments and split baskets | Right. Made returns and supplier accounts ERPNext's matter |
| Guard when adding to the basket, never at completion | After payment, refusing makes a paid customer without an order | Checking at the end | Right |
| Only the seller's location on a channel (CM-028) | Stops orders splitting | Splitting afterwards in ERPNext | Right. Replaces a rule CM-008 that was never built |
| Reconcile job alerts and never repairs (CM-027) | A wrong automatic refund is worse than an alert | Automatic orders or refunds | Right for low volume. Look again if alerts become frequent |
| Delivery with Medusa's own options (CM-031) | Fast, tested, no new service | A separate delivery engine now | Right for launch. Cut-off times are only words |
| Plans paid here, plans owned by Matlao (CM-032) | One payment set-up; Matlao keeps its product | Moving plans into Medusa | Not proven with real Paystack |
| Manual Mobile Money with staff confirmation (CM-033) | It is how many customers pay | Card and in-app payment only | Useful, and the most delicate flow here. Depends on people being on time |
| Safeguards before merging alone (CM-030) | Money code needs a second look | Trusting every merge | Right. `main` is protected since 24 Dec; an automatic undo on staging is not proven yet |
| Three equal servers with automatic takeover (CM-034) | The shop survives the loss of one | One server with backups; a managed database | Promising. Each real server was lost on purpose on 24 Dec; the longest pause was 30 seconds and no basket was lost. More parts to look after |

## Decisions that no longer agree

- **The CETECH storefront.** CM-009 says this team builds it later. On 23 Dec the [Complicated Storefront](https://github.com/WB-DevWorld/Complicated-Storefront) project began planning a storefront for many brands. CM-009 is probably replaced. **The owner should confirm**, and the register should then say so.
