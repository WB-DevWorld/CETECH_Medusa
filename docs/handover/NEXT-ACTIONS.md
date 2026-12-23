# Next actions

One current page: what is live, what is off, what comes next. Replace lines when they change; do not append a log (decisions go in DECISION-REGISTER.md, older notes are in HISTORY.md). Last changed 23 Dec 2026.

## Now

| Place | State |
|---|---|
| Staging | Live, from `main`. Paystack test key; products, stock and tax from the Bridge |
| Production | Deployed 19 Dec at `560d7c9` on the Paystack test key. Not launched: no published products at the last readiness check (19 Dec) |

**Built and switched off, or waiting for set-up**

- More delivery choices and the CETECH Ghana pickup address (CM-031): built; reach staging after merge when the seed runs again (`commerce-seed`), production on the owner's word. Tell the Matlao team (contract, row 4). Once Matlao shows the new options, switch off the plain GHS 30 Delivery with `ACTION=off` `src/scripts/flat-delivery.ts` (owner, 23 Dec: yes; production on the owner's word; `ACTION=on` undoes it).
- Staff guide for manual MoMo and the delivery cut-offs (STAFF-GUIDE-MOMO-AND-DELIVERY.md) and the staging test for both (STAGING-TEST-DELIVERY-AND-MOMO.md): written 23 Dec, not yet run.
- Manual Mobile Money (CM-033, MANUAL-MOMO.md): built. Waits for the owner's MoMo account settings, the seed run again, and the Matlao team's waiting screen. Staff check payments under MoMo payments in the admin. 23 Dec review fixes: the compose files pass the MOMO_ settings; checking hours 8:30 am to 5:00 pm, Monday to Saturday, with proof after 4:00 pm promised by 9:30 am the next checking day. Matlao must treat a MoMo order as paid only once confirmed.

- Staging releases only after green checks, with rollback: waits for the owner's set-up (CONTINUOUS-DELIVERY.md).
- Watching production from the staging server: waits for `WATCH_PUBLIC_URL` on staging (MONITORING.md).
- Signed order messages to the Bridge: wait for `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`. The Bridge has a receiver since 0.15.2. Until then it reads orders hourly.
- Matlao's plan payments (CM-032): built in Medusa, off until `MATLAO_PLANS_SECRET` is set and Matlao's side is built (MATLAO-PLAN-PAYMENTS.md).
- Merging without the owner: not approved. Every merge waits for the owner.

## Next, in order

1. **The safeguards** (approved by the owner, 22 Dec): merge them, do the set-up in CONTINUOUS-DELIVERY.md, then prove that a broken change cannot merge and that a failed staging release goes back.
2. **Update Medusa to 2.24.3**: 2.24.0 is in the range of CVE-2026-154363 (fixed in 2.24.2; low for us, because no shop uses customer accounts yet).
3. **Launch, each step on the owner's word:** products published, a practice order placed and cancelled, Bridge order reading on, production brought up to `main` (including `channel-company.js` for CM-028 and CM-029), then the live key and GO (PRODUCTION-LAUNCH-RUNBOOK.md).

## Waiting for the owner

- Cancel staging order 18 (the split test).
- The Paystack account details for live payments.
- One return and refund policy (MX-005).
- Who builds the CETECH Next.js storefront (CM-009 says this team, later; README and AGENTS.md cover the backend only).
