# Open issues, blockers and questions for the owner

## Questions for the owner (group them when you ask; each has a recommendation and default)

1. **Domains** for staging and production Medusa (Store API and admin). Rec: a staging subdomain under a CETECH domain, admin restricted. Default: one staging domain, admin on the same host behind strong passwords.
2. **Paystack test secret key** for staging. Default: Paystack not offered; staging uses the manual provider.
3. **Real warehouse, cost centre and store address** for each company. Default: placeholders stay, marked `placeholder: true`.
4. **Real delivery zones and prices.** Default: GHS 30 flat.
5. **Mixed-basket payment:** one charge split to subaccounts (rec) or one checkout per company (today's default).
6. ~~Stock held twice~~ **Decided 17 Dec** (CETECH-ERPNext ADR-0009): Medusa's own open orders added back, buffer 2 per item. Built in Bridge 0.14.2.
7. ~~Draft or submitted Sales Orders~~ **Decided 17 Dec:** draft (ADR-0009). Built in Bridge 0.14.2.
8. **Who builds the CETECH Next.js storefront** (the second channel)? Rec: this team, later, as a separate repo or folder. Default: nobody yet.
9. **Marketplace Medusa:** this team, later? Rec: yes, after the shop is live. Default: not started.
10. **Tax:** confirm the 20% combined line with an accountant. Default: unchanged.
11. **Old staging copy** on Matlao's staging server: OK to stop it once the new staging works? Default: keep until you say.

## Blockers

- **No product flow from ERPNext yet.** The Bridge's Medusa adapter (merged 17 Dec) sends stock and reads orders but never creates products, variants, prices or stock levels, and nobody has planned that part. Until then staging can only use sample products, and the Bridge's stock figures need products whose variant SKU is the ERPNext Item code. Raise it with the ERPNext team; make it easy from here (admin key, webhooks, conventions).
- **Tax and delivery accounts for Bridge orders.** The Bridge holds an order for a person unless each stock location (`erpnext_tax_account`, `erpnext_delivery_account` in metadata) or its connection names those accounts. The seed doesn't set them yet.
- **No server deployment** on the new Dokploy projects yet.

## Known gaps and technical debt

- Fulfilment isn't sent to or from Medusa; Matlao's dispatch doesn't mark the Medusa order fulfilled.
- The GHS 30 delivery line on the 15 Dec staging order wasn't checked.
- No file module (local disk). Fine while images are PIM URLs; needs object storage if anyone uploads in the admin. (DonLoft, the planned storage control plane, is an empty repo today.)
- No returns or refunds flow.
- No customer accounts in Medusa (Matlao passes email only).
- `medusa-payment-paystack` is a community plugin pinned at 2.1.1; watch for updates and re-review on upgrade.
- Medusa pinned at 2.24.0; check upstream releases before upgrading and run the full CI.
- GitGuardian flagged `${X_PASSWORD:?…}` compose placeholders in the Matlao repo before; avoid that pattern in new compose files.
