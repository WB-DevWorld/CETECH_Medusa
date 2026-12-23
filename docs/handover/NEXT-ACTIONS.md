# Next actions

One current page: what is live, what is off, what comes next. Replace lines when they change; do not append a log (decisions go in DECISION-REGISTER.md, older notes are in HISTORY.md). Last changed 23 Dec 2026.

## Now

| Place | State |
|---|---|
| Staging | Live, from `main`. Paystack test key; products, stock and tax from the Bridge |
| Production | Deployed 19 Dec at `560d7c9` on the Paystack test key. Not launched: no published products at the last readiness check (19 Dec) |

**Built and switched off, or waiting for set-up**

- Staging releases only after green checks, with rollback: waits for the owner's set-up (CONTINUOUS-DELIVERY.md).
- Watching production from the staging server: waits for `WATCH_PUBLIC_URL` on staging (MONITORING.md).
- Signed order messages to the Bridge: wait for `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`. The Bridge has a receiver since 0.15.2. Until then it reads orders hourly.
- Merging without the owner: not approved. Every merge waits for the owner.

## Next, in order

1. **The safeguards** (merged 23 Dec, PR 25): do the set-up in CONTINUOUS-DELIVERY.md, then prove that a broken change cannot merge and that a failed staging release goes back.
2. **Medusa 2.24.3** (from 2.24.0, past CVE-2026-154363): check it on staging; production gets it at its next deploy.
3. **Launch, each step on the owner's word:** products published, a practice order placed and cancelled, Bridge order reading on, production brought up to `main` (including `channel-company.js` for CM-028 and CM-029), then the live key and GO (PRODUCTION-LAUNCH-RUNBOOK.md).

## Waiting for the owner

- Cancel staging order 18 (the split test).
- The Paystack account details for live payments.
- One return and refund policy (MX-005).
- Who builds the CETECH Next.js storefront (CM-009 says this team, later; README and AGENTS.md cover the backend only).
