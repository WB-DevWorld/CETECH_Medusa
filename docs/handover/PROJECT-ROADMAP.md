# Roadmap (RECOMMENDED; reorder with the owner)

| Phase | Goal | Done when | Needs |
|---|---|---|---|
| 0. Take over (now) | Read this handover, verify it, report to the owner | Report with numbered questions sent | — |
| 1. Staging on the new server | Medusa, Postgres, Redis on the CETECH_Medusa staging Dokploy project with an https domain | Migrate, seed, admin, sample products, smoke checkout pass on the server; backups running | Domain (Q1) |
| 2. Matlao on the new staging | Matlao team points `MATLAO_SHOP_STORES` at it | A Matlao staging order becomes a Medusa order with the right company and delivery line | Matlao team |
| 3. Paystack test | Real test charge from Matlao through Paystack, webhook registered | Paid order created only after verification; amount mismatch refused | Test key (Q2) |
| 4. Bridge readiness (built 18 Dec, needs staging) | Admin key, webhooks, fulfilment intake, conventions frozen (MEDUSA-FOR-THE-BRIDGE.md) | The Bridge team can publish products and read orders on staging | Bridge team |
| 5. Real catalogue on staging | Bridge publishes PIM/ERPNext products, prices and allocation | Matlao shows real products with right prices and stock; orders reach ERPNext as Sales Orders | Bridge team, Q3, Q6, Q7 |
| 6. Fulfilment and returns | Delivery Notes → Medusa fulfilment; returns and Paystack refunds | Full order lifecycle tested on staging | Bridge team |
| 7. Production | Same on the production project | Owner's typed go, live keys, restore proven | Owner |
| 8. Later | CETECH Next.js storefront (its channel must sell `cb` first, CM-024), marketplace Medusa, plans/wallet/Promote as modules | Each by owner decision | Owner |
