# Open issues, blockers and questions for the owner

## Questions for the owner (group them when you ask; each has a recommendation and default)

**Answered 18 Dec** (see DECISION-REGISTER.md CM-005 to CM-013): 1, 3, 4, 5, 8, 9, 10, 11. Still open: 2 (Paystack test key; staging stays simulated until then). New: the Bridge's limited admin key (see Blockers).

1. **Domains** for staging and production Medusa (Store API and admin). Rec: a staging subdomain under a CETECH domain, admin restricted. Default: one staging domain, admin on the same host behind strong passwords.
2. **Paystack test secret key** for staging. Default: Paystack not offered; staging uses the manual provider.
3. **Real warehouse, cost centre and store address** for each company. Default: placeholders stay, marked `placeholder: true`.
4. **Real delivery zones and prices.** Default: GHS 30 flat.
5. ~~Mixed-basket payment~~ **Settled 20 Dec (CM-024):** Consolidated Businesses sells everything; one checkout, one payment, no split. The owner confirmed (21 Dec) one Paystack account for both storefronts. Still open: whose account it is and its details (from the owner).
6. ~~Stock held twice~~ **Decided 17 Dec** (CETECH-ERPNext ADR-0009): Medusa's own open orders added back, buffer 2 per item. Built in Bridge 0.14.2.
7. ~~Draft or submitted Sales Orders~~ **Decided 17 Dec:** draft (ADR-0009). Built in Bridge 0.14.2.
8. **Who builds the CETECH Next.js storefront** (the second channel)? Rec: this team, later, as a separate repo or folder. Default: nobody yet.
9. **Marketplace Medusa:** this team, later? Rec: yes, after the shop is live. Default: not started.
10. **Tax:** confirm the 20% combined line with an accountant. Default: unchanged.
11. **Old staging copy** on Matlao's staging server: OK to stop it once the new staging works? Default: keep until you say.

## Blockers

- **Production launch** waits on the owner's items in NEXT-ACTIONS.md. Production is deployed on the Paystack test key, connected to the Bridge, with off-site backups; what is missing is published products, a practice order and the owner's GO.

- **Tax and delivery accounts for Bridge orders.** The Bridge holds an order for a person unless each stock location (`erpnext_tax_account`, `erpnext_delivery_account` in metadata) or its connection names those accounts. The seed doesn't set them yet.

## Known gaps and technical debt

- Fulfilment from ERPNext reaches Medusa only once Bridge PR 34/36 is merged and switched on (Medusa's side is ready and tested in CI); Matlao's dispatch doesn't mark the Medusa order fulfilled.
- Signed order webhooks are built here, and the Bridge has a receiver since 0.15.2. Both sides are off until the owner types `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`.
- The GHS 30 delivery line on the 15 Dec staging order wasn't checked.
- No file module (local disk). Fine while images are PIM URLs; needs object storage if anyone uploads in the admin. (DonLoft, the planned storage control plane, is an empty repo today.)
- No returns flow. Refunds work from Medusa Admin (STAFF-GUIDE-ORDERS.md); a refund of a real shop payment has not been tried.
- No customer accounts in Medusa (Matlao passes email only).
- `medusa-payment-paystack` is a community plugin pinned at 2.1.1; watch for updates and re-review on upgrade.
- Medusa pinned at 2.24.0, which is in the range of CVE-2026-154363 (fixed in 2.24.2; the one address it concerns is closed in `src/api/middlewares.ts`, CM-036). Update to 2.24.3 after the 26 Dec launch.
- GitGuardian flagged `${X_PASSWORD:?…}` compose placeholders in the Matlao repo before; avoid that pattern in new compose files.
