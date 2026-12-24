# Glossary

Words as this project uses them.

| Word | Meaning |
|---|---|
| **AccessLobby** | The owner's sign-in service. It says who a person is; Medusa keeps that person's orders and addresses |
| **Bridge, Commerce Bridge** | The app inside ERPNext that moves products, prices, stock, tax, orders and deliveries between ERPNext and the shops |
| **Captured** | Paystack or a member of staff confirmed the money. Only then is an order paid |
| **Channel** | A Medusa sales channel: the list of products one shop may sell. Each shop has its own key for its channel |
| **CM-xxx, M-xxx** | Decision numbers. CM is this repository's register; M is Matlao's |
| **Company** | An ERPNext company that sells here, known by a short word: `cetech`, `cb` (Consolidated Businesses), `bpa` (BPA CETECH GLOBAL LTD, for Matlao's plans) |
| **Complicated Storefront** | The project that builds CETECH's own web shop on this Medusa |
| **GETFund, NHIL, VAT** | Ghana's three taxes shown on a basket. ERPNext sets them; prices already include them |
| **Hold** | Stock set aside for an order (a Medusa reservation). A Mobile Money order also has a time limit on its hold |
| **LL-xxx** | A numbered lesson. Numbers never change |
| **Location** | A Medusa stock location: one for each company, carrying its ERPNext names |
| **Matlao** | The hair and beauty app whose shop sells from this Medusa |
| **Minor units, pesewas** | Hundredths of a cedi. GHS 215.00 is 21500 pesewas |
| **MoMo** | Mobile Money. Two ways: through Paystack, or by hand to the shop's own account with staff checking |
| **MX-xxx** | A numbered finding in the experience audit |
| **Owner** | The person who decides. Also, on a product (`metadata.owner`), the business that supplied it. The context tells which |
| **Owner path** | A file that needs the owner's approval of the exact commit ([list](../../.github/owner-paths)) |
| **PIM** | Product information management: product text, pictures and identity, inside ERPNext's site |
| **Placeholder** | A value set by us until the real one is given, marked `placeholder: true` |
| **Publishable key** | A `pk_` key that tells Medusa which shop is asking. It is not a secret, but it is not written in this repository |
| **Seed** | The set-up script that makes the region, companies, channels, delivery choices and keys. Safe to run again |
| **Smoke test** | A script that walks one whole journey against a running server |
| **Staging** | The practice shop. No real money |
| **Takeover** | Another server becomes the main one after a loss, without a person |
| **Status words** | planned, built, merged, deployed, tested, accepted, production-ready. Each means exactly itself ([AGENTS.md](../../AGENTS.md#hard-rules)) |
