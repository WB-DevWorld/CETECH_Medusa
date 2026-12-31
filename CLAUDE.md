# Start here, every session

1. Read [PROJECT_KNOWLEDGE_INDEX.md](PROJECT_KNOWLEDGE_INDEX.md), the one way into everything that is known. Its part "The whole ecosystem" explains the business, the companies, the shops and the systems.
2. Read [AGENTS.md](AGENTS.md): what this repository owns, and the hard rules.
3. Read [PROJECT_AUDIT_STATUS.md](PROJECT_AUDIT_STATUS.md): what was checked, on which day, and what nobody has checked. **It also says whether work is paused.**
4. Read the documents of your subject before you plan or build. Don't start from the code alone.

## Which source wins

1. What the owner approved (the [decision register](docs/handover/DECISION-REGISTER.md) and [the ecosystem's decisions](docs/ecosystem/DECISIONS_AND_HISTORY.md))
2. The current document that owns the subject, named in the index
3. What the code and the servers do, checked today
4. Older discussions
5. Open proposals
6. Your own recommendation

**Code never silently replaces what was agreed.** When 1 and 3 differ, write the difference in [REQUIREMENTS_AND_GAPS.md](docs/ecosystem/REQUIREMENTS_AND_GAPS.md), and say so to the owner if it needs a decision.

## Before you propose or build

- Look for an earlier decision on the subject. If your idea contradicts one, name it and say why.
- Name the requirement (RQ number) or the owner's words that the work serves.
- Keep the borders in [SYSTEMS_AND_DATA.md](docs/ecosystem/SYSTEMS_AND_DATA.md): one system writes each fact. Other teams' repositories are for reading.

## Before you finish

- Update the documents in the same change ([what to update when](DOCUMENTATION_MAINTENANCE.md#what-to-update-when)), also when a decision was only discussed: write it as a proposal.
- Write open questions down where the next person will look: [REQUIREMENTS_AND_GAPS.md](docs/ecosystem/REQUIREMENTS_AND_GAPS.md).
- Use the status words exactly. Implemented is not tested, and tested is not live.
- This repository is public. No secrets, server addresses, names of people or private business details.
