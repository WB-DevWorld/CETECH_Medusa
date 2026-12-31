# Rules for agents working in CETECH_Medusa

Begin with `CLAUDE.md` (how a session starts, which source wins) and `PROJECT_KNOWLEDGE_INDEX.md`. Then read this page and `docs/handover/NEXT-ACTIONS.md`.

## What this repository is

The **Medusa v2 commerce backend** behind the **Matlao shop** and **CETECH's own new shop**. It holds CETECH's sellable catalogue, prices, carts, stock holds, orders, returns and Paystack payments, for the companies CETECH runs (today **Consolidated Businesses** and **CETECH Ghana**; all companies are in `docs/ecosystem/BUSINESS_ECOSYSTEM.md`). It was built in `WB-DevWorld/ContentDomains` (`services/commerce`, PRs 181, 182, 183, 185 and 187) and moved here on 18 Dec 2026 with its commit history.

## What you own, and what you don't

| You own (build and maintain here) | You don't own (know it, integrate with it, never build it here) |
|---|---|
| The Medusa server, its configuration, modules, subscribers, workflows and scripts | **The Matlao app and its storefront** (`WB-DevWorld/ContentDomains`). Matlao's team builds the shop screens, the bag, the member's orders, connected stores and their fees |
| The Store API surface Matlao uses, documented in `docs/handover/MATLAO-STOREFRONT-CONTRACT.md` | **ERPNext** (`WB-DevWorld/CETECH-ERPNext`) |
| Companies, stock locations, sales channels and publishable keys | **The PIM** (`WB-DevWorld/cetech_pim`) |
| The Paystack payment provider and payment checks | **The Commerce Bridge** (`WB-DevWorld/cetech_commerce_bridge`), including its `medusa/` adapter |
| Medusa's deployment on the CETECH_Medusa Dokploy project (staging and production), backups, monitoring | WooCommerce stores, the Delivery Engine plugin, ERPNext POS |
| The Medusa admin, and later (if the owner confirms) the marketplace Medusa | Matlao's sign-in (AccessLobby) |

If a change needs ERPNext, the PIM or the Bridge to change, write it up as a request to that team (see `docs/handover/ERPNEXT-PIM-COMMERCE-BRIDGE-INTEGRATION.md`); do not reach into their repositories. If a change alters anything in the storefront contract, update the contract doc in the same pull request and tell the Matlao team before merging.

## Hard rules

1. **No secrets, keys, real IP addresses or server dashboard links in this repository.** It is public. Secrets live only in Dokploy's environment settings or a root-only env file on the server.
2. **The owner types every key** (Paystack, publishable keys handed to Matlao, admin keys handed to the Bridge). Test keys only until the owner says live.
3. **Nothing goes to production, takes real money, or changes a live shop without the owner's typed approval in the current session.** One approval is one action.
4. ERPNext stays the single source of truth for everything CETECH owns (items, prices, stock on hand, costs, accounts). **Medusa never becomes a second place where products, prices or stock are typed in by hand.** Products arrive from the Bridge.
5. Never `docker compose down -v`, delete volumes, or drop the database without the owner's word.
6. A green build is not a deployment, and a deployment is not a working shop. Use the status words planned, built, merged, deployed, tested, accepted, production-ready exactly. Say what was mocked.
7. Keep the checks green: `pnpm typecheck`, `pnpm test`, `pnpm build`, and the CI job (migrate, seed twice, checkout smoke test). Never skip or weaken a check to get a merge through.
8. A pull request that touches a path in `.github/owner-paths` needs the owner's yes for its last commit, and no pull request merges without the owner until they switch that on (`docs/handover/CONTINUOUS-DELIVERY.md`).
9. In docs and commits, call the owner "the owner". Never write the owner's name or email.

## Quality standard

Every pull request answers the quality gate (`docs/quality/QUALITY-GATE.md`, in the PR template): Verified, Failed, Unverified or N/A for each item, never a tick for something nobody checked. Record experience problems in `docs/quality/EXPERIENCE-AUDIT.md` (MX-xxx). The adoption record is `docs/quality/README.md` (CM-027).

## How to report

Plain English, result first, then done / next / left. Group questions for the owner, number them, and give each a recommendation and a default. Engineering choices are yours.

## At the end of every session

Bring `docs/handover/NEXT-ACTIONS.md` up to date (replace lines, do not append a log), and update `docs/handover/CURRENT-STATE-AUDIT.md` (if the state changed) and `docs/handover/DECISION-REGISTER.md` (if something was decided), so the next agent can continue. If the change touches another system, a company, a shop or a requirement, update its page in `docs/ecosystem/` too.
