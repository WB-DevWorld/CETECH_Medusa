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

- **Production launch (19 Dec evening)** waits on the owner's items in LAUNCH-OWNER-TODO.md. The largest: the Bridge (and PIM) on **production** ERPNext, without which production Medusa has nothing to sell; Paystack live activation; the off-site bucket.

- **Products from ERPNext wait on us.** The ERPNext team built products and prices to Medusa (Bridge PR 36, 18 Dec, not merged, off). It needs from this team: the **staging https address** and a **limited admin key**. Medusa open source has no per-key permissions (a secret key acts as the admin user who made it), so "limited" means a dedicated Bridge admin user plus a route allow-list in this repo for that user. **The user, the allow-list and the key script are built and merged (18 Dec, MEDUSA-FOR-THE-BRIDGE.md); what is left is the staging address, then the owner runs the script on staging and types the key into the Bridge.** Their sender also needs each company's stock location `company` metadata and `store.metadata.channel_companies`, which the seed sets.
- **Tax and delivery accounts for Bridge orders.** The Bridge holds an order for a person unless each stock location (`erpnext_tax_account`, `erpnext_delivery_account` in metadata) or its connection names those accounts. The seed doesn't set them yet.
- **No server deployment** on the new Dokploy projects yet.

## Known gaps and technical debt

- Fulfilment from ERPNext reaches Medusa only once Bridge PR 34/36 is merged and switched on (Medusa's side is ready and tested in CI); Matlao's dispatch doesn't mark the Medusa order fulfilled.
- Signed order webhooks are built here but the Bridge has no Medusa receiver yet (its team's work); leave `BRIDGE_WEBHOOK_URL` empty until it has one.
- The GHS 30 delivery line on the 15 Dec staging order wasn't checked.
- No file module (local disk). Fine while images are PIM URLs; needs object storage if anyone uploads in the admin. (DonLoft, the planned storage control plane, is an empty repo today.)
- No returns or refunds flow.
- No customer accounts in Medusa (Matlao passes email only).
- `medusa-payment-paystack` is a community plugin pinned at 2.1.1; watch for updates and re-review on upgrade.
- Medusa pinned at 2.24.0; check upstream releases before upgrading and run the full CI.
- GitGuardian flagged `${X_PASSWORD:?…}` compose placeholders in the Matlao repo before; avoid that pattern in new compose files.
