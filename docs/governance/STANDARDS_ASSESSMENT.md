# Standards assessment

How this project compares with current practice. Checked 24 Dec 2026 by the team itself, from the code, the settings visible on GitHub and the documents.

**This is a self-check. The project holds no certificate, no auditor has looked at it, and nothing here claims compliance.** "Status" is our judgement (**INFERRED** from the evidence beside it); "Next" is **RECOMMENDED**. The standards' names and editions were looked up on the same day ([references](../project/REFERENCES.md#standards)). ISO texts must be bought and were not read in full, so those rows compare with their published scope only.

**Status:** *Good* means in place with evidence. *Partly* means real gaps. *Weak* means mostly missing.

## Summary

| Standard | Why it matters here | Status | Most important gap | Priority |
|---|---|---|---|---|
| OWASP Top 10:2025 | A public shop that takes money | Partly | Admin open to the internet, no roles for staff | High |
| OWASP ASVS 5.0.0 | A checklist for the server and sign-in | Partly, not assessed line by line | No line-by-line review | Medium |
| PCI DSS 4.0.1 | Card payments | Card data never reaches us | Ask Paystack which form applies | Medium |
| Ghana's Data Protection Act, 2012 (Act 843) | Customers' personal data | Weak | Registration unknown, deletion decided but not built, no request procedure | High |
| ISO/IEC 27001 | Managing information security as an organisation | Weak | No management system. Not a goal today | Low |
| ISO/IEC 25010:2023 | Words for product quality | Partly | Load and accessibility unproven | Medium |
| ISO/IEC/IEEE 12207:2026 | The life of software, from need to retirement | Partly | Roles depend on one person | Low |
| WCAG 2.2 AA | Staff pages; each shop does its own pages | Unknown | Never tested | Medium |
| Secure development, DevSecOps | Fewer weaknesses reach production | Partly | No code scanning | High |
| Twelve-Factor App | Runs the same everywhere | Good | None important | Low |
| Tests and continuous integration | Money code changes often | Good | No measured coverage; no load test on production | Medium |
| Infrastructure as code | Rebuilding a server | Partly | Load balancer, firewall and names are set by hand | Medium |
| GitHub practice, Conventional Commits, SemVer | Others can follow the changes | Partly | No licence, tags or releases | Low |
| SOLID, DRY, KISS | Code others can change | Good | A few known repeats | Low |

## OWASP Top 10:2025

| Risk | What is in place | Gap and next step |
|---|---|---|
| A01 Broken access control | Bridge allow-list; shop read from the channel; stranger can't see a Mobile Money order; order transfer closed | Free Medusa has no staff roles. Few Admin users; restrict `/admin` by address |
| A02 Security misconfiguration | Unsafe settings stop the start ([launch-checks.ts](../../src/lib/launch-checks.ts)) | Admin is reachable from the internet |
| A03 Software supply chain failures | Lockfile, days of waiting, pinned Actions, build scripts by list | Dependabot alerts are on since 24 Dec. `pnpm audit` lists 25 advisories in packages Medusa brings (21 high); not studied one by one |
| A04 Cryptographic failures | HTTPS at the edge; HMAC-SHA256 on messages; ES256 sign-in notes | Private network between the servers is not encrypted (accepted, CM-034) |
| A05 Injection | Medusa's data layer; request bodies checked for shape; screenshot type read from its bytes | None known |
| A06 Insecure design | Decisions and risks written down; "paid but no order" designed for | No threat model as a document |
| A07 Authentication failures | Customers have no passwords here; strong secrets enforced | Staff: a second step is built (CM-067), off until the owner enters its key; limits on wrong passwords are built (CM-049) |
| A08 Software or data integrity failures | Signed messages; owner approves exact commits for risky files | None known. `main` is protected since 24 Dec, so this can't be passed by |
| A09 Security logging and alerting failures | Error, payment and takeover alerts built | Production's alerts reach the owner since 24 Dec. A record of staff changes is on production since 28 Dec (CM-049) |
| A10 Mishandling of exceptional conditions | Unclear payment answers never become orders; side work never breaks a sale; failure paths tested | A refused email at Paystack answers 500 instead of 400 ([backlog](../project/BACKLOG.md)) |

## Payment cards (PCI DSS 4.0.1)

The shopper types the card on Paystack's own page, so no card number reaches this server (**VERIFIED** in code: only references and amounts are kept). The PCI Council's FAQ 1588 says the script rule of the shortest form (SAQ A) does not apply to a merchant that sends the shopper away to the processor's page. Which form the selling company must complete, if any, is **UNKNOWN**. **Next:** the owner asks Paystack.

## Personal data

What is held, who sees it and for how long is in [SECURITY.md](../../SECURITY.md#personal-data). Gaps: registration with Ghana's Commission is **UNKNOWN**, screenshots must go 90 days after the order is closed (CM-039) but nothing deletes them yet, and nobody has a procedure when a customer asks for a copy or deletion. Selling abroad (CM-037) brings other countries' laws. This needs an adviser; it is not a question for engineers alone.

## ISO/IEC 27001 (information security management)

It certifies an organisation, not a repository. Present here: access rules, change approval, backups, a restore that was tried, an incident procedure, a risk list. Missing: named roles, regular management review, supplier agreements, staff training, internal audits. **Next:** none now; use the risk list and this page as the start if a customer ever asks for it.

## ISO/IEC 25010:2023 (product quality)

| Characteristic | State |
|---|---|
| Functional suitability | Good: whole journeys are tested |
| Performance efficiency | Partly: one shopper is well inside the budgets; ten who never pause are not (MX-008) |
| Compatibility | Good: a written contract with each partner |
| Interaction capability | Unknown: staff pages not tested with a keyboard or screen reader (MX-010) |
| Reliability | Good: each production server was lost on purpose and no basket was lost |
| Security | Partly: above |
| Maintainability | Good: typed, tested, extended without changing Medusa |
| Flexibility | Partly: one country and one currency today |
| Safety | Not relevant to a shop backend |

## Life cycle (ISO/IEC/IEEE 12207:2026)

Needs, design, building, checking, release, running and upkeep each have a document in the [index](../../PROJECT_KNOWLEDGE_INDEX.md). Two gaps: one person approves everything and holds every key (R-12), and nothing says how the system would be retired. **Next:** a second person who can sign in and approve.

## Development practice

| Practice | Evidence | Gap |
|---|---|---|
| Secure development, DevSecOps | Review gate, secrets rule, tests of security behaviour, GitGuardian on pull requests | Secret scanning since 24 Dec, but no code scanning (CodeQL is free for a public repository) |
| Tests | Unit tests and six whole journeys in CI | No coverage figure. We do not recommend chasing one; test each new failure instead |
| Continuous delivery | Merge releases to staging. Production is always the owner's typed yes | The outside check after a staging release waits for its secrets |
| Twelve-Factor | Settings from the environment, stateless server, backing services by address, same image everywhere | Uploads stay on one server until `S3_*` is set |
| Infrastructure as code | Compose files, server set-up script, takeover rehearsal script | OVHcloud's network, firewall and load balancer are written steps, not code. Fine for three servers |
| SOLID, DRY, KISS | Rules in plain files in [src/lib/](../../src/lib/), thin modules around them, no fork | Three outgoing messengers repeat some code. Join them when a fourth appears |
| Commit messages, versions | Plain sentences with the decision number, pull request for every change | Not Conventional Commits, and no SemVer releases. Nobody installs this as a package, so we recommend neither. A tag for each production release would help |
| GitHub | Template, CI, Dependabot, contribution and security pages | Licence and description are missing |

## Do these first

1. **Done, 24 Dec:** production's alert address is set and the owner confirmed the test alert.
2. **Done by the owner, 24 Dec:** the rules for `main`, secret scanning, push protection, Dependabot alerts and private reporting.
3. Owner with an adviser: data protection registration, and a procedure for customers' requests. This team: the deletion of Mobile Money screenshots (CM-039).
4. This team: restrict the Admin by address, and answer 400 where Paystack refuses an email.
5. This team: a keyboard and screen-reader check of the staff pages.

**Look at this page again** at each production release that changes payments or sign-in, and at least every six months.
