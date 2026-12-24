# Open issues, blockers and questions for the owner

## Questions for the owner (group them when you ask; each has a recommendation and default)

**Answered 18 Dec** (see DECISION-REGISTER.md CM-005 to CM-013): 1, 3, 4, 5, 8, 9, 10, 11. 2 was answered the same day: staging takes Paystack test cards. **Open on 24 Dec:** how dollar orders are paid (CM-037), and whether CM-009 still stands.

1. **Domains** for staging and production Medusa (Store API and admin). Rec: a staging subdomain under a CETECH domain, admin restricted. Default: one staging domain, admin on the same host behind strong passwords.
2. **Paystack test secret key** for staging. Default: Paystack not offered; staging uses the manual provider.
3. **Real warehouse, cost centre and store address** for each company. Default: placeholders stay, marked `placeholder: true`.
4. ~~Real delivery zones and prices~~ **Settled 23 Dec (CM-031).**
5. ~~Mixed-basket payment~~ **Settled 20 Dec (CM-024):** Consolidated Businesses sells everything; one checkout, one payment, no split. The owner confirmed (21 Dec) one Paystack account for both storefronts. Still open: whose account it is and its details (from the owner).
6. ~~Stock held twice~~ **Decided 17 Dec** (CETECH-ERPNext ADR-0009): Medusa's own open orders added back, buffer 2 per item. Built in Bridge 0.14.2.
7. ~~Draft or submitted Sales Orders~~ **Decided 17 Dec:** draft (ADR-0009). Built in Bridge 0.14.2.
8. **Who builds the CETECH Next.js storefront?** CM-009 says this team. In fact the [Complicated Storefront](https://github.com/WB-DevWorld/Complicated-Storefront) project is building it. The owner has not confirmed that this replaces CM-009. Default: that project builds it.
9. **Marketplace Medusa:** this team, later? Rec: yes, after the shop is live. Default: not started.
10. **Tax:** confirm the 20% combined line with an accountant. Default: unchanged.
11. **Old staging copy** on Matlao's staging server: OK to stop it once the new staging works? Default: keep until you say.

## Blockers

- **Production launch** waits on the owner's items in NEXT-ACTIONS.md. Production runs on three servers with the Paystack test key; what is missing is published products, a practice order, the live key and the owner's GO.

- **Tax and delivery accounts for Bridge orders.** The Bridge holds an order for a person unless each stock location (`erpnext_tax_account`, `erpnext_delivery_account` in metadata) or its connection names those accounts. The seed doesn't set them yet.

## Known gaps and technical debt

- Fulfilment from ERPNext reaches Medusa only once it is switched on in the Bridge (built on both sides); Matlao's dispatch doesn't mark the Medusa order fulfilled.
- Signed order webhooks are built here, and the Bridge has a receiver since 0.15.2. Both sides are off until the owner types `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`.
- Uploaded files need a bucket: the S3 module is built and used when `S3_BUCKET` is set. Fine while images are PIM URLs; set it before anyone uploads in the admin (MX-011).
- No returns flow. Refunds work from Medusa Admin (STAFF-GUIDE-ORDERS.md); a refund of a real shop payment has not been tried.
- Customer accounts exist only through a shop's signed note (CM-036); on at staging, off on production. Matlao passes an email only.
- `medusa-payment-paystack` is a community plugin pinned at 2.1.1; watch for updates and re-review on upgrade.
- Dependabot alerts and secret scanning are off in GitHub (owner; [SECURITY.md](../../SECURITY.md)).
- GitGuardian flagged `${X_PASSWORD:?…}` compose placeholders in the Matlao repo before; avoid that pattern in new compose files.
