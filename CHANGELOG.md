# Changelog

What changed for people who use, run or connect to CETECH Medusa. Newest first. There are no numbered releases yet: staging and production run a commit of `main`, so entries are by date and pull request. The form follows [Keep a Changelog](https://keepachangelog.com). Rebuilt on 24 Dec 2026 from the commit history. "Off" means merged but waiting for a setting.

**On production since 28 Dec 2026, 17:11:** `c72c2a7`, everything up to and including PR 105. Production's alerts reach the owner since 24 Dec. The shop is not open yet.

## Unreleased

### Added
- Off with plan payments: a Matlao wallet top-up can be paid through the plan payment calls (CM-069). Run `matlao-plans.ts` again to make its product.
- Each delivery on an order says its kind in `metadata.cetech_delivery.type`, such as `delivery-same-day` (CM-070), so ERPNext needn't know it by its name.
- A shopper can cancel an order that waits for manual Mobile Money, until they send proof (`POST /store/momo/:order_id/cancel`, CM-073). The payment page also gets the order's number and times.
- Staff alerts about one order say when it happened and link to the page where it is dealt with (CM-073).
- A check that each shop's key reaches only that shop's baskets and orders runs with every change (`scripts/smoke-shop-scope.mjs`).

### Fixed
- "Not enough in stock" is said in shoppers' words and never names ids; when an item sells out while somebody is paying, it tells them not to pay again (CM-073). "Not enough in stock for your basket" now begins "Not enough stock for your basket".
- An item keeps VAT, NHIL and GETFund when its basket changes. Before, one of them could be missing and another be there twice; the total was right ([issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95)).

## 28 December 2026, the January release ([PR 105](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105))

### Added
- Medusa Admin tells staff what comes next (CM-059): a To do page, the next step on each order, whether shoppers can buy each product in each shop, and Mobile Money checked one payment at a time. The Commerce Bridge can read the same product answer (`GET /admin/bridge/shop-results`).
- The Commerce Bridge's key may mark a fulfilment sent, with its tracking number, and delivered.
- Pieces sold for each product of a shop, and its best sellers, at `/store/sold` (off until `SOLD_COUNTS=true`).
- Delivery choices say their rules, short names and French text as values, once `delivery-facts.ts` has run on a server.
- A shop can read whether an order was paid with test or real money, at `/store/orders/:id/payment-mode`.
- A shop's server can read a signed-in customer's group names and own quantity prices (CM-052, `/store/customers/me/groups`, `/store/quantity-prices`).
- ERPNext can send each company's delivery days and hours to `POST /admin/bridge/delivery-settings`, and the shops then show them (CM-064). Choices and orders also say `open` and `included`. Nothing changes until ERPNext's side is switched on.
- Next-day and same-day choices say their hours and the day they arrive when paid now, and same-day is offered only while it can arrive today (CM-060). Ordering and paying stay open at every hour.
- Manual MoMo customers read that delivery counts from staff's confirmation, and no check is promised on a day without delivery (CM-060).
- A list of public holidays for each selling company, in Admin under Settings, Delivery holidays (CM-048). Next-day and same-day choices, and the orders made with them, carry the days without delivery in `metadata.cetech_delivery.closed`.
- Requests about one manual MoMo payment take turns (CM-056): the first decision of staff counts, and a transaction ID confirms one order only.
- Next-day and same-day delivery say that we deliver Monday to Saturday (CM-047). Run `delivery-words.ts` once on a running server.
- A list from the Store API holds at most 500 items; a larger `limit` is refused (CM-049). No shop of ours asks for more.
- **Settings, Staff changes** in Admin: who changed what, for 180 days (CM-049).
- One Mobile Money transaction ID confirms one order; staff see when two orders give the same one (CM-050).
- A new brand's shop without a change of code (CM-051): `new-shop.ts` makes its sales channel and key, and `PAYSTACK_SHOPS` gives it Paystack payments with its own return page. Off while the setting is empty.
- Off: CETECH's own shop can hear that an order was paid, is ready to collect, was sent, cancelled or refunded (CM-053), once `CETECH_ORDER_WEBHOOK_TOPICS` names the messages.
- Off: a shop's own server can read its orders and money of each day at `/shops/<shop>/totals` (CM-054), once `SHOP_TOTALS_SECRETS` holds its secret.
- For whoever runs the servers: `restore.sh` puts a dump back without touching the live database, `day-report.sh` shows a day in numbers, and there is a plan for the first week after opening ([MONITORING.md](docs/handover/MONITORING.md#the-first-week)).
- One automated check walks the whole buying journey in both shops, from the Bridge's product to return and refund (`scripts/smoke-journey.mjs`).

### Changed
- An order is cancelled only when its money is paid back. If Paystack does not confirm the refund, the order stays as it was and staff read what to do (CM-068).
- Before a refund, Medusa looks at Paystack for one of the same amount that it does not know yet, and writes that down instead of making another (CM-068).
- A basket's prices are looked up again when a payment starts. If the total changes, the payment is refused once with `code: total_changed`, so that the shop shows the new total (CM-052).
- Staff open a return in Admin; `POST /store/returns` always answers 400 (CM-049).
- An event whose handler fails is tried up to 3 times, and a slow one no longer holds up the others.

### Security
- A second sign-in step for staff (CM-067), off until its key is entered. New staff passwords need 12 characters, and a sign-in is made only for an invited address ([steps](docs/handover/STAFF-SECOND-STEP.md)).
- A shop's key reaches its own shop's baskets, orders and payments (CM-065). A payment that has started is not changed; the shop starts it again.
- Production limits what one internet address may ask in a minute, and payment messages are taken only with Paystack's signature (CM-062).
- Wrong staff passwords, and requests for a new one, are limited (CM-049).
- Medusa Admin refuses pictures, PDFs and other files, and says to add them in the PIM (CM-046). Lists (CSV) still upload.

### Fixed
- A Commerce Bridge or Matlao that doesn't answer no longer holds up Medusa's other events, and messages to CETECH's own shop and to Matlao about tracked sales are tried for about a day (CM-066).
- The three servers: after a network cut between all of them the shop comes back by itself; a lost server's half-finished saves let go after a minute instead of 2 hours.
- Error alerts name the action, the table and the reason only.
- Changes to one order take turns. The Bridge gets a normal answer when it asks for the same parcel again (CM-068).
- A customer whose Mobile Money order staff cancelled reads that it was cancelled, and it leaves staff's list (CM-068).
- The written restore steps put a backup beside the live database and swap the names, so a damaged or older backup can't harm the shop. A list says what to check after any restore.
- The restore steps warn that an error can show a customer's details.
- The Paystack steps say to add Medusa's webhook address beside the others and never to replace one.
- When Medusa is stopped while an order is being made, the order is finished first (45 seconds instead of Docker's 10). When it is killed, staff are told of the order that was cut short (CM-055).

## On production since 26 Dec, 21:57

### Added
- Limits on orders paid by manual Mobile Money (CM-045): at most 10 pieces of one product, one unpaid order for each person, and a message to staff when an order holds the last pieces.

### Fixed
- A shopper whose first try is declined, and who then pays on the same Paystack page, gets their order ([#98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98)). Before, Medusa took the money and made no order.
- When Paystack does not answer, Medusa stops waiting after 15 seconds; before, there was no limit and the basket stayed locked meanwhile.
- A refund is sent to Paystack once only. Before, a broken connection could send it up to four times.

## On production since 26 Dec, 16:13

### Fixed
- A basket that was paid while its promotion ended still becomes an order ([#81](https://github.com/WB-DevWorld/CETECH_Medusa/pull/81)).
- The three production servers' programs start again by themselves after Docker alone crashes ([#83](https://github.com/WB-DevWorld/CETECH_Medusa/pull/83)).

### Added
- A storage report for our own servers. It removes nothing and is not installed anywhere ([#75](https://github.com/WB-DevWorld/CETECH_Medusa/pull/75)).

## On production since 24 Dec, 13:04 (documents and checks only)

- One place to start for every document, rules that keep documents true, and an automatic check. The tests also fail when a new setting reaches no server.
- `main` is protected: nothing merges without green checks. GitHub's secret scanning, push protection, Dependabot alerts and private vulnerability reports are on.
- The speed test judges the server and not the network ([#61](https://github.com/WB-DevWorld/CETECH_Medusa/pull/61)).

## 24 Dec 2026

### Added
- Customer sign-in for our own shops through AccessLobby (CM-036), off ([#57](https://github.com/WB-DevWorld/CETECH_Medusa/pull/57)).
- Each shop has its own Paystack return page and label (CM-035) ([#49](https://github.com/WB-DevWorld/CETECH_Medusa/pull/49)).
- A guide, a check and a speed test for any shop ([#55](https://github.com/WB-DevWorld/CETECH_Medusa/pull/55)).
- What this project learned, for other teams ([#47](https://github.com/WB-DevWorld/CETECH_Medusa/pull/47)).

### Changed
- Same-day and next-day delivery are refused when the address names a region other than Greater Accra (CM-042) ([#84](https://github.com/WB-DevWorld/CETECH_Medusa/pull/84)).
- Medusa 2.24.3 and vite 8 ([#60](https://github.com/WB-DevWorld/CETECH_Medusa/pull/60)).
- A basket made with a product that left the shop is refused, not only an added line ([#58](https://github.com/WB-DevWorld/CETECH_Medusa/pull/58)).

### Security
- Customers can no longer register with a password, which let anyone claim another person's email ([#49](https://github.com/WB-DevWorld/CETECH_Medusa/pull/49)).
- Asking for another customer's order is closed (CVE-2026-154363) ([#57](https://github.com/WB-DevWorld/CETECH_Medusa/pull/57)).

## 23 Dec 2026

### Added
- Production on three servers that take over from each other (CM-034) ([#43](https://github.com/WB-DevWorld/CETECH_Medusa/pull/43), [#46](https://github.com/WB-DevWorld/CETECH_Medusa/pull/46)).
- Manual Mobile Money with a time limit, proof and staff confirmation (CM-033) ([#33](https://github.com/WB-DevWorld/CETECH_Medusa/pull/33)).
- Matlao's plans paid through Medusa (CM-032), off ([#34](https://github.com/WB-DevWorld/CETECH_Medusa/pull/34)). Answers say test or real money ([#44](https://github.com/WB-DevWorld/CETECH_Medusa/pull/44)).
- Next-day, same-day and bus-station delivery; free from GHS 10,000; pickup address (CM-031) ([#32](https://github.com/WB-DevWorld/CETECH_Medusa/pull/32)).
- Checked releases to staging with rollback, and the owner gate (CM-030) ([#25](https://github.com/WB-DevWorld/CETECH_Medusa/pull/25)).

### Fixed
- An order whose Mobile Money staff captured with Medusa's own button is no longer cancelled ([#39](https://github.com/WB-DevWorld/CETECH_Medusa/pull/39)).
- Renaming a company also corrects its delivery codes ([#44](https://github.com/WB-DevWorld/CETECH_Medusa/pull/44)).

## 21 Dec 2026

### Added
- An alert when a Paystack payment has no order (MX-001) ([#21](https://github.com/WB-DevWorld/CETECH_Medusa/pull/21)).
- Paid lines that left the shop are marked for staff (MX-002) ([#23](https://github.com/WB-DevWorld/CETECH_Medusa/pull/23)).
- The quality standard and its gate (CM-027) ([#20](https://github.com/WB-DevWorld/CETECH_Medusa/pull/20)).

### Changed
- Consolidated Businesses sells every online order; owners stay as labels; a basket takes only what its shop may sell (CM-024 to CM-026) ([#18](https://github.com/WB-DevWorld/CETECH_Medusa/pull/18)).
- Both shops sell from the Consolidated Businesses store only (CM-028, CM-029) ([#19](https://github.com/WB-DevWorld/CETECH_Medusa/pull/19), [#22](https://github.com/WB-DevWorld/CETECH_Medusa/pull/22)).

## 18 and 19 Dec 2026

### Added
- The repository, moved from ContentDomains with its history ([#1](https://github.com/WB-DevWorld/CETECH_Medusa/pull/1)).
- Staging, then the first production server, with daily and six-hourly dumps ([#2](https://github.com/WB-DevWorld/CETECH_Medusa/pull/2), [#3](https://github.com/WB-DevWorld/CETECH_Medusa/pull/3), [#10](https://github.com/WB-DevWorld/CETECH_Medusa/pull/10)).
- The Bridge's limited key, signed order messages (off) and an Admin page for the key ([#4](https://github.com/WB-DevWorld/CETECH_Medusa/pull/4), [#7](https://github.com/WB-DevWorld/CETECH_Medusa/pull/7)).
- VAT, NHIL and GETFund as separate lines, set by ERPNext (CM-022, CM-023) ([#11](https://github.com/WB-DevWorld/CETECH_Medusa/pull/11), [#12](https://github.com/WB-DevWorld/CETECH_Medusa/pull/12)).
- Unsafe settings stop the server from starting ([#10](https://github.com/WB-DevWorld/CETECH_Medusa/pull/10)).

### Changed
- Consolidated Businesses' short word became `cb` (was `consolidated`).

## 14 Dec 2026

### Added
- The first Medusa: Ghana in cedis, two companies, two channels, Paystack; built inside the Matlao project (M-117).
