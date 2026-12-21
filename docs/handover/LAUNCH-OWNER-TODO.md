# What the owner must decide or provide before launch

For the production launch planned on 19 Dec 2026, evening (PRODUCTION-LAUNCH-RUNBOOK.md). Written 18 Dec 2026. Each item has a recommendation and what happens by default. ⛔ means the launch cannot happen without it.

## Decide

1. ⛔ **Where products come from on production.** The Bridge and the PIM are not installed on **production** ERPNext yet (CETECH-ERPNext MIGRATION.md as read on 18 Dec; confirm with the ERPNext team), and Medusa takes products only from the Bridge (AGENTS.md rule 4). Rec: ask the ERPNext team today whether they can install the Bridge on production ERPNext and connect it to production Medusa by tomorrow afternoon. Default: if not, the launch moves to the day after they can; Medusa production can still be deployed and rehearsed tomorrow, without products.
2. ⛔ **Which company or companies sell at launch.** Rec: CETECH only at launch if Consolidated Businesses' production ERPNext names or accounts are not ready; add it when they are. Default: both, if both have real names.
3. ⛔ **Which legal entity's Paystack account takes the money.** Update 20 Dec (CM-024): Consolidated Businesses sells every online order and no split will be built, so one Paystack account serves both storefronts (**confirmed by the owner 21 Dec**). Still to come from the owner: whose account it is, its details and live activation. Earlier text, kept for history: one Paystack business receives every payment until split payments are built (CM-008). Rec: the Paystack business of the company that sells at launch; if both sell, one checkout per company is today's rule and both settle to that one account, so the owner's accountant must agree how the other company is paid. Default: none (blocks live payments).
4. **Rehearse on production with a Paystack test key first** (runbook step 8). Rec: yes, in the afternoon. Default: yes.
5. **Alert channel.** Rec: an ntfy topic on the owner's phone for launch night (no account); Discord, Slack or Google Chat if the team already uses one. Default: none (errors only in the log; the readiness check warns).
6. **Who gets an admin login on production.** Every admin can do everything (no roles in Medusa open source). Rec: the owner only at launch, more later by invite. Default: the owner only.
7. **Protect the admin screen** (`/app`). Rec: within the first week, put `/app` behind Cloudflare Access (or an IP allow-list) as the staging domain sits behind Cloudflare; strong unique passwords now. Default: strong passwords only.
8. **ERPNext cost centre for shop orders on production** (open question from the ERPNext team, NEXT-ACTIONS.md). Rec: the selling company's main cost centre. Default: none (blocks item 11).
9. **Delivery and tax for launch.** Delivery GHS 30 flat and free pickup (CM-007); tax shown as 20% inside ERPNext's price (CM-011; an accountant's check is still open). Rec: launch with these. Default: these.

## Provide (the owner types every secret, in Dokploy or the Paystack dashboard; never in chat or git)

10. ⛔ **Paystack live mode:** the business activated for live payments in Ghana (business documents and settlement bank account accepted by Paystack), MoMo and card enabled, then the **live secret key** typed into Dokploy at launch, and the live webhook and callback URLs set in the dashboard (runbook step 7). The **test** key again for the rehearsal.
11. ⛔ **Real company details from production ERPNext** for each selling company: ERPNext company name, warehouse, cost centre, tax account and delivery account (the ERPNext team can read them off), and the store's street address for pickup.
12. ⛔ **Off-site backup storage:** an S3-compatible bucket only for this (Backblaze B2 RECOMMENDED, as the ERPNext suite uses), its endpoint, region, key id and secret, typed into Dokploy's S3 Destinations.
13. ⛔ **DNS:** the A record for the production Medusa subdomain to the production server (runbook step 1).
14. ⛔ **Three new secrets** for production (`POSTGRES_PASSWORD`, `JWT_SECRET`, `COOKIE_SECRET`, each `openssl rand -hex 32`), typed into the Environment tab.
15. ⛔ **Matlao production details:** the address of Matlao production's shop return page (for `PAYSTACK_CALLBACK_URL` and `STORE_CORS`), and the Matlao team's slot to switch `MATLAO_SHOP_STORES` on Matlao production.
16. ⛔ **Bridge team's slot:** install and connect the production Bridge (item 1), type the Bridge key the owner makes, publish products, and switch on order sync at launch.
17. **GitHub secrets** for the uptime check: `PROD_MEDUSA_URL`, `PROD_PUBLISHABLE_KEY`, `ALERT_WEBHOOK_URL` (MONITORING.md).
18. ⛔ **Typed approvals at launch time**, one per step: deploy production (step 4); switch production to live (step 10); GO (go/no-go); the Matlao switch (step 11).
