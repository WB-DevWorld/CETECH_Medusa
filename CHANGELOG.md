# Changelog

What changed for people who use, run or connect to CETECH Medusa. Newest first. There are no numbered releases yet: staging and production run a commit of `main`, so entries are by date and pull request. The form follows [Keep a Changelog](https://keepachangelog.com). Rebuilt on 24 Dec 2026 from the commit history. "Off" means merged but waiting for a setting.

**On production since 24 Dec 2026:** `b5fb68a`, everything up to and including PR 70. Production's alerts reach the owner since the same day. The shop is not open yet.

## Unreleased (on `main`, not on production)

### Added
- Next-day and same-day choices say their hours and the day they arrive when paid now, and same-day is offered only while it can arrive today (CM-060). Ordering and paying stay open at every hour.
- Manual MoMo customers read that delivery counts from staff's confirmation, and no check is promised on a day without delivery (CM-060).
- A list of public holidays for each selling company, in Admin under Settings, Delivery holidays (CM-048). Next-day and same-day choices, and the orders made with them, carry the days without delivery in `metadata.cetech_delivery.closed`.
- Requests about one manual MoMo payment take turns (CM-056): the first decision of staff counts, and a transaction ID is taken for one order only.
- Next-day and same-day delivery say that we deliver Monday to Saturday (CM-047). Run `delivery-words.ts` once on a running server.
- Limits on orders paid by manual Mobile Money (CM-045): at most 10 pieces of one product, one unpaid order for each person, and a message to staff when an order holds the last pieces.

### Fixed
- A shopper whose first try is declined, and who then pays on the same Paystack page, gets their order ([#98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98)). Before, Medusa took the money and made no order.
- When Paystack does not answer, Medusa stops waiting after 15 seconds; before, there was no limit and the basket stayed locked meanwhile.
- A refund is sent to Paystack once only. Before, a broken connection could send it up to four times.
- A basket that was paid while its promotion ended still becomes an order ([#81](https://github.com/WB-DevWorld/CETECH_Medusa/pull/81)).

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
