# Roadmap

Phases 0 to 8 are from the handover of 18 Dec 2026. State checked 24 Dec 2026. The order after the launch is **RECOMMENDED**; the owner decides. Single tasks are in the [backlog](../project/BACKLOG.md).

| Phase | Done when | State |
|---|---|---|
| 0. Take over | The owner has a report and answered the questions | Done 18 Dec |
| 1. Staging on its own server | A test checkout passes there; backups run | Done 18 Dec |
| 2. Matlao on the new staging | A Matlao order becomes a Medusa order | Done 18 Dec |
| 3. Paystack test payments | An order exists only after the payment is verified | Done 18 Dec, with test cards |
| 4. Ready for the Bridge | The Bridge publishes products and reads orders on staging | Done |
| 5. Real catalogue | Real products, prices and stock; orders reach ERPNext | Works on staging. Production waits for ERPNext's update there |
| 6. Fulfilment and returns | A whole order's life on staging | Fulfilment built on both sides. Returns: rule settled, no flow in any system |
| 7. Production | The owner's typed GO, live key, restore proven | Three servers run and passed the crash tests; not launched |
| 8. Later | Each by the owner's decision | Below |

## After the launch (RECOMMENDED order)

1. Watch the first orders, payments and stock closely; refund one on purpose.
2. Several sellers and US dollars (CM-037), once the fields and the dollar payment method are settled.
3. Signed order messages to the Bridge, so orders reach ERPNext in seconds.
4. A returns flow, agreed by Matlao, Medusa and ERPNext together.
5. A delivery service with real cut-off times, for all shops.
6. A marketplace on a second Medusa (CM-010).
