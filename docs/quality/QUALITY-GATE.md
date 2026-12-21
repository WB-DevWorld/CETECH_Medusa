# Quality gate

Work counts as done only when its pull request passes this gate. Scale the effort to the risk: a typo fix answers most items "N/A" in one line, while a change to payment needs evidence for every item. Use the "Quality gate" section of the pull request template.

## The four answers

Every item gets one of these answers. A box that nobody checked is **unverified**, never ticked.

- **Verified**: give the evidence (test name, CI step, command output, screenshot, dated staging check).
- **Failed**: say what fails and link the audit finding (`MX-xxx`).
- **Unverified**: say why and what would verify it.
- **N/A**: say why it doesn't apply.

## The ten questions

1. **Need.** What does a shopper, staff member or connected system need from this change, and does the change meet it without adding effort elsewhere? Would removing something be better?
2. **Whole journey.** Follow it from the shop through Medusa, Paystack and the Bridge to ERPNext and back. Does every step still hold, including the handoff check (who confirms completion, what the customer sees meanwhile, who owns recovery)?
3. **States.** Are pending, refused, failed, partial, expired and conflict states handled and reported honestly? Is anything shown as done before the system that owns it confirms it?
4. **Money and totals.** Do amounts, currency, tax lines and the charged total still match to the pesewa?
5. **Rules on the server.** Are channel, price, stock, tax, payment and access rules enforced by Medusa, not trusted from a client?
6. **Contract.** Does the Store API or Bridge contract change? If so, the contract doc is updated in this PR, the change is additive, or it is agreed with the other team.
7. **Messages.** Are errors, alerts and Admin text plain English and actionable, with no secrets or internal ids the reader cannot use?
8. **Accessibility.** For Admin pages: keyboard, focus, labels, contrast and screen reader. A manual check is needed; an automated score alone is not evidence.
9. **Speed and cost.** Any effect on the budgets in `README.md`, query counts, payload size or server load? Are lists bounded?
10. **Recovery and data.** Are migrations reversible or safe, and is rollback written down? Is personal data kept to the minimum? Is a new failure mode monitored?

The PR is complete when no item is **Failed** without an accepted audit finding, and every **Unverified** item has a named next step. A high score on the other items never makes up for a failure on 3, 4 or 5.
