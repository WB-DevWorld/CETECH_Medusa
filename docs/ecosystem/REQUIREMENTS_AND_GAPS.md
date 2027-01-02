# What was asked, what exists, and what is missing

The owner's requirements beside what the systems really do, and the gaps by priority. Checked 31 Dec 2026, compared again 2 Jan 2027, against the code of each repository ([versions](../../PROJECT_AUDIT_STATUS.md#what-was-read)); other teams' tests were read, not run. When a gap closes, write the date and the proof in its row; don't delete it before the next monthly look.

## Requirements

**Source:** S = system requirements of 19 Dec, W = retail workflow of 26 Dec (both private documents of the owner), else the decision. **Status:** *Verified* = built, and seen working where it counts today; *Not verified* = built, but only tested with made-up data; *Partly*; *Missing*; *Different* = built another way than asked; *Unclear*.

### Centre and companies

| Id | Asked for | What exists | Status | Gap |
|---|---|---|---|---|
| RQ-01 | ERPNext is the central truth; no second place for products, prices, stock (S) | Bridge writes, Medusa Admin is not used for it; prices and stock come from ERPNext | Verified on staging | |
| RQ-02 | Several companies, each sale traceable to company and business (S) | Companies and cost centres in ERPNext, company on each order line | Not verified for the seven businesses; till of CETECH Ghana live | GAP-05 |
| RQ-03 | VAT, NHIL, GETFund switchable for a company **and for a cost centre**; exports at zero (S) | Switch for a company. Nothing found for a cost centre | Partly | GAP-15 |
| RQ-04 | Businesses named in S, among them Robo Jewelry | Seven suppliers and CETECH Ghana; Robo Jewelry not found | Unclear | GAP-05 |
| RQ-05 | Tax-authority invoices (E-VAT) follow the law | Planned in ERPNext's set-up list; no connection | Missing | GAP-04 |

### Buying and the PIM

| Id | Asked for | What exists | Status | Gap |
|---|---|---|---|---|
| RQ-06 | A customer's request starts the cycle, in the shop or online (W) | Request, buying, telling the customer | Not verified; online door off | GAP-07 |
| RQ-07 | Automatic re-order (W) | ERPNext's own, set-up script | Not verified; levels not filled in | GAP-07 |
| RQ-08 | Pieces, packs, cartons, pallets, each with its picture (W) | Units, selling units and pictures; packs to Medusa off | Partly | GAP-07 |
| RQ-09 | AI reads the pack, staff approve the source text (W) | Built with a prompt library; off, tried with a stand-in only | Not verified | GAP-07 |
| RQ-10 | No product twice (W) | Barcode and name are compared before making one | Not verified | |
| RQ-11 | Item code by the system; a code for each selling company, not editable, **and the shop shows the seller's code** (W; said again 31 Dec) | Codes are given (PIM D73). On at the Medusa staging store since 31 Dec, one seller for each product (ERPNext team's report). Medusa copies the code to the order line; neither shop shows it | Partly | GAP-21 |
| RQ-12 | Retail, quantity and wholesale prices; above the last step only for wholesale customers (W) | Built in PIM, Bridge, Medusa (CM-052) and WooCommerce; off | Not verified. Trade terms not decided | GAP-07 |
| RQ-13 | Price engine from landed cost, lowest price, approval below it (S) | Built as a part of the PIM (D34, D71); working prices out from cost is off | Not verified. Since 31 Dec also the rule for every shop: EC-24 | GAP-06, GAP-22 |
| RQ-14 | At the till before any web shop (W) | "Can the till sell it?" | Not verified on production | |
| RQ-15 | Words, ten search phrases, language for each shop and market (W) | Built; Medusa takes each shop's own words (CM-057); off | Not verified | GAP-07 |
| RQ-16 | Delivery for each shop; no publishing without it (W) | Built; the hold is off | Not verified | GAP-08 |
| RQ-17 | AI refines pictures, one at a time redone (W) | Built, off, never tried with a real provider | Not verified | GAP-07 |
| RQ-18 | Every kind of goods, services and digital too; Google's categories (S) | 157 kinds, Google's list. Services sell in Medusa without stock; bookings don't reach ERPNext | Partly | GAP-15 |

### Selling

| Id | Asked for | What exists | Status | Gap |
|---|---|---|---|---|
| RQ-19 | One Medusa and one WooCommerce connection for many shops (S) | Both | Verified for two Medusa channels on staging | |
| RQ-20 | Each shop chooses its products (S); only the PIM may allow (EC-11) | Allowed shops, hide switch in Matlao | Verified on staging | |
| RQ-21 | Several companies sell the same product in one shop, one payment (W, EC-14) | Built in PIM, Bridge, Medusa; shops read it in part; off | Not verified | GAP-07 |
| RQ-22 | Dollars for Intl Buyers Company (EC-14, EC-15) | Medusa's part; no Flutterwave | Partly | GAP-11 |
| RQ-23 | Pay by Mobile Money by hand, Paystack, Flutterwave **and Stripe** (W) | The first two | Partly. No Stripe code anywhere | GAP-11 |
| RQ-24 | Buy without an account, make one afterwards (W) | New shop and WooCommerce yes; Matlao needs a member | Different for Matlao | GAP-15 |
| RQ-25 | Choose the place before browsing, at the product or at checkout (W) | WooCommerce plugin all three; Medusa shops at checkout. New shop: decided 31 Dec to ask for region, town and area before a delivery price shows; not built | Partly | GAP-08 |
| RQ-26 | Matlao's receipt looks like Matlao, each other shop has its own (S) | Shops write their own messages; **neither Medusa shop makes a receipt** (the ERPNext team's reading, 31 Dec) | Not verified. Paystack's own receipt shows one business name for all | GAP-10 |
| RQ-27 | Matlao's plans paid through Medusa (S, EC-13) | Built on both sides, off | Not verified | GAP-07 |
| RQ-28 | Capacity: 20,000 customers, 5,000 orders a day, 100,000 products (S) | Medusa: searched with a million made-up products on a small machine; ERPNext never given many orders at once; Matlao reads 1,000 products | **Not proven** | GAP-12 |
| RQ-29 | Pages in 2.5 s, basket and checkout about 1 s (owner, 31 Dec) | On staging, 1 Jan, the new shop kept every step under 2 s with 1, 2, 5 and 10 buyers ([the storefront team's test](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/docs/quality/LOAD-TESTS.md#buying-with-the-real-medusa)); address and delivery take a little over 1 s. 25 buyers missed the target on a test machine with one Medusa process | Partly | GAP-12 |

### After the order, and running it

| Id | Asked for | What exists | Status | Gap |
|---|---|---|---|---|
| RQ-30 | A web order becomes a complete sale in ERPNext (W) | Draft order and payment; a person submits | Different on purpose (ADR-0009, the owner's choice). One order seen on staging | GAP-01 |
| RQ-31 | Pick, pack, pickup notice or delivery (W) | Built; the shop is told through the Bridge | Not verified | GAP-01 |
| RQ-32 | Returns and refunds followed to the books (W) | ERPNext side on its production since 31 Dec, 20:01; shops by hand | Partly | GAP-02 |
| RQ-33 | An order is never paid in name only; exact amount (overview) | Checked in code and tests | Verified in tests, never with real money | GAP-01 |
| RQ-34 | Production goes on when a server is lost (CM-034) | Three servers, crashed one by one on 24 Dec | **Verified** | |
| RQ-35 | Nothing on production without the owner (hard rule 3) | Rules and protected branch. A Deploy button takes `main`, not an approved commit | Partly | GAP-03 |
| RQ-36 | Staff never guess (EC-18) | Guided pages in PIM, Bridge, Medusa Admin | Not verified with real staff | GAP-14 |
| RQ-37 | Pictures kept once, served fast (S) | Picture store built, waits for storage | Partly | GAP-07 |
| RQ-38 | Outside sellers in 2027 (EC-16) | Designs in three places | Missing | GAP-09 |
| RQ-39 | A record that stays true (EC-23) | This folder, a daily comparison, a check in the tests | Begun 31 Dec | GAP-13 |

## Gaps

**Kind:** *fault* (repair it), *unproven* (test it), *switch* (built, somebody decides), *missing* (build it), *decision* (the owner's), *record* (documents). A repair never changes a requirement by itself. **Size** is a rough judgement: S = a day or less of work, M = days, L = weeks.

| Id | Priority | Gap and evidence | What it means for the business | Technical side | Systems | Depends on | Recommended | Kind, size | Owner's yes? |
|---|---|---|---|---|---|---|---|---|---|
| GAP-01 | **Critical** | **No real sale has ever gone the whole way.** No live payment, no published product on production Medusa, one draft order in ERPNext's staging (24 Dec), Mobile Money's staff half untested on staging | Nobody knows whether the first customer gets goods and a right receipt | IN-06 to IN-09 are proven by tests with stand-ins | All | Counted, costed, approved products | One product and one order through everything on staging, declined card first, then its refund; the same once on production with a small real payment | Unproven, M | Yes, for real money |
| GAP-02 | **Critical** | **Returns and refunds are not one process.** ERPNext's part is on its production since 31 Dec, 20:01 (Bridge 0.39.0), and no real return has gone through it; no shop has a way to ask; a refund is started by hand in another system | Money back twice, or goods back without money; disputes | IN-15: a person books each refund | All | Policy for faulty goods in the new shop (CM-042). The return period differs: 7 days at CETECH Ghana's WooCommerce shop, 14 at Matlao and the new shop; whether that is meant is open at the ERPNext team | Agree one page: who receives, checks, pays, books. Try it with GAP-01's order. Build forms only afterwards | Missing and unproven, M | Yes: the policy |
| GAP-03 | **High** | **`main` is ahead of what was approved.** `78196ec` is on `main`, its last check is red (a timing fault of a test), and it is on no server. A Deploy on production would install it | An emergency Deploy brings untested code | Production services follow `main` | Medusa | The pause | Until the next release: "Rebuild" only. Then let production follow a release branch or tag | Fault, S | Yes (`ops/`) |
| GAP-04 | **High** | **Tax and legal set-up is not confirmed:** tax numbers are placeholders, VAT registration for each company, E-VAT, data protection registration and online buyers' cancellation right were never checked by an adviser. Since 1 Jan the ERPNext team has a researched page of [tax rules](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/business/TAX.md) with points for the accountant; it is no advice. How a sale abroad is taxed is a proposal (ADR-0046) | Wrong invoices, fines, a stop to card payments | Templates exist; no E-VAT connection | ERPNext, all shops | Accountant, lawyer | One meeting each with a written list; answers into this record | Decision, M | Yes |
| GAP-05 | **High** | **The companies on paper and in the systems may differ.** Seven supplying companies start 1 Jan 2027; The ERPNext team records that the owner kept the date on 31 Dec; on its live system the companies are not set up yet (its G-02, read 1 Jan, 05:20, and unchanged on 2 Jan; **whether it was done on 1 January is written nowhere**). Robo Jewelry and others from the requirements are not in the set-up; the legal form is unknown here | Books begun on the wrong footing are costly to change | Scripts rehearsed | ERPNext | GAP-04 | Confirm the list of companies before the first entry of 2027 | Decision, S | Yes |
| GAP-06 | **High** | **Goods are not ready to sell:** real costs, counted stock and a second approver are missing for most products. Opening stock was booked on ERPNext's production on 1 Jan from planned numbers, not from a count (their status page) | Shops open empty, or sell at a loss | Prices from cost are off | PIM, ERPNext | Staff | Twenty products first, all the way; then weekly batches | Missing work of people, L | Yes: who approves |
| GAP-07 | **High** | **Much is built and switched off,** in every system: order messages, several sellers, companies' own codes, quantity prices, words for each shop, plans, picture store, AI, second sign-in step, order reading on production | Work paid for and not used; or switched on unchecked | ERPNext lists its [switches](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/reference/SWITCHES.md); no list says who, when and after which check | All | GAP-01 | One switching plan: order, person, check, way back | Switch, M | Yes, each on production |
| GAP-08 | **High** | **Delivery is decided in three places** (Medusa's options, the WooCommerce plugin, ERPNext's delivery set-up) | The same address can get two prices in two shops; each change is made three times | IN-04 joins only days and hours | Medusa, WooCommerce, ERPNext | Delivery HQ is a proposal | Until then one table of prices and areas that all three follow, compared monthly. Then decide on Delivery HQ | Decision, S now, L later | Yes |
| GAP-09 | **High** | **Three plans for outside sellers:** Matlao as marketplace, the new platform's stores and sellers, a second Medusa. Who checks a seller, holds the money and answers for returns is open | Months of work twice; legal risk with other people's money | Different records and ids | Matlao, new shop, Medusa, ERPNext | GAP-04 | Decide one home before more is built | Decision, S | Yes |
| GAP-10 | Medium | **One Paystack account for several sellers and brands,** its name on every receipt; the message signature we check is being replaced by Paystack | A customer reads another name; one key change stops every shop | Only the older signature is checked ([Paystack's page on webhooks](https://paystack.com/docs/payments/webhooks/)) | Medusa, WooCommerce | Paystack's answer | Ask Paystack whether one account may collect for several companies. Accept both signatures. Nobody deletes the secret key before | Fault and decision, S | Yes, before release |
| GAP-11 | Medium | **Dollars and Stripe:** Flutterwave has not confirmed in writing; Stripe was asked for in the workflow and nobody has built or refused it | No sales abroad | Dollar region not switched on | Medusa, shops | Flutterwave, lawyer | Say openly whether Stripe is still wanted: earlier advice was that it doesn't fit a company in Ghana | Decision, M | Yes |
| GAP-12 | Medium | **Capacity is not proven** for the asked figures | The first busy day finds the limit | Medusa's repair waits ([PR 118](https://github.com/WB-DevWorld/CETECH_Medusa/pull/118)); ERPNext never tried with many orders; Matlao's limit of 1,000 products | All | A quiet staging | One agreed load test with real figures, step by step | Unproven, M | Yes for `ops/` |
| GAP-13 | Medium | **Documents had drifted:** rows of our register, the servers' version, returns, price rule; ERPNext's file for production names 0.30.0 while 0.44.0 runs; CM-009 | The next session builds on something untrue | Checks see links and names, not truth | All | | Corrected here on 31 Dec; ERPNext's file reported in this record. Daily comparison from now on | Record, S | Only CM-009 |
| GAP-14 | Medium | **No real staff member has done the whole path alone,** and one person holds every key and approval | Errors on the first day; nothing moves when the owner is away | | All | People | Two staff, one morning, twenty products. Name a second key holder ([ERPNext's page](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/runbooks/SECOND_KEY_HOLDER.md)) | Unproven and decision, S | Yes |
| GAP-15 | Medium | **Differences nobody has decided:** tax switch for a cost centre, guest checkout on Matlao, bookings in ERPNext | Small today, awkward later | | ERPNext, Matlao | | The owner says for each: build, or accept as it is | Decision, S | Yes |
| GAP-16 | Low | **A released product reaches production Medusa within the hour.** Answered by the ERPNext team ([answer of 30 Dec](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95#issuecomment-8238554457), their report): the rounds for products and stock figures are on there; a product goes out only after a person approved it **and** released it for the shops, and arrives as a draft. Nothing was approved or sent by then | A product stands in Medusa earlier than expected, unseen by customers until somebody publishes it | Sending prices, reading orders and publishing at once are off, so a product would arrive without its price | PIM, Bridge, Medusa | | They write on issue 95 before the first products. Open: switch product sending off until then? | Decision, S | Yes |
| GAP-17 | Medium | **Paid orders that wait are not pushed to a person** in every system; nobody is told that a draft product waits in Medusa | A customer waits for a day | Each app has its own list | All | GAP-07 | One morning list for each role | Missing, M | No |
| GAP-18 | Low | **One lost promise for 2 January:** the delivery words say "No deliveries on Friday 1 January" until a release removes them (CM-047) | A stale sentence on a shop that isn't open | Needs a release; releases are paused | Medusa | The pause | With the next release | Fault, S | Part of it |
| GAP-19 | Low | No error tracking; Admin never tried with a screen reader; no licence; no outside security test | Later repairs take longer | MX-009, MX-010 | Medusa | | As in the [backlog](../project/BACKLOG.md) | Missing, M | Licence |
| GAP-20 | Low | Reviews, loyalty, referral, tickets joined to an order | Wished for, not needed to open | No owner in any system | All | GAP-01 | After the first month of sales | Missing, L | Yes |
| GAP-21 | High, before a second seller is switched on | **No Medusa shop shows the seller's own code.** The owner decided on 18, 26 and 31 Dec that the code tells the same item of two companies apart. Matlao shows the version's code, the new shop the item code ([ERPNext's G-01](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/business/WANTED_AND_REAL.md)) | Customer, label and order name a code that doesn't say who sold it | Medusa already gives the shops `cetech_sellers` with the code and copies it to the line (CM-037) | Matlao, new shop, Bridge | The proof on staging, with an order | The shops' teams show it; Medusa needs nothing more as far as read | Missing, S | No: decided |
| GAP-22 | Medium | **Two decisions on discounts meet.** 31 Dec: the final price, quantity steps and wholesale prices come from ERPNext, and "a shop makes no discount of its own" (EC-24). 14 Dec: promotions and coupons live in Medusa (M-113). Medusa can still make them; none existed on production on 24 Dec, when last looked | Two prices for one product, or no coupons at all | Medusa's promotion module stays usable in Admin | Medusa, ERPNext, shops | | Until the owner says: make no promotion in Medusa Admin. Then ask once whether coupons are wanted, and who keeps them | Decision, S | Yes |
| GAP-23 | Low, **before a shop sends place IDs** | **A corrected address keeps its old place ID,** and a shop that saves the address again without it loses it. Tried on a local copy, 31 Dec | A parcel's ID names another town than its words | Two small changes, not started (CM-076) | Medusa | The end of the pause | Build both, tell [POII issue 446](https://github.com/WB-DevWorld/POII/issues/446), then the shops may send IDs | Missing, S | Given 31 Dec; the release asks again |
| GAP-24 | Medium | **A second shop for FLAIROC is asked of Medusa while building is paused.** The ERPNext team reports the owner's wish of 2 Jan: on staging by next week (EC-30). The pause of 31 Dec has not been lifted | Teams wait for each other, or work goes on that the owner had stopped | No new code: one company, one channel, delivery choices, a Paystack entry and a restart, on staging. The company's short code is for good | Medusa, ERPNext, new shop | ERPNext's names on staging; the shop's return page | Nothing starts before the owner's word. Production is a question of its own | Decision, S | Yes |

Weaknesses that could be misused are not on this page. They are kept in the owner's private notes, as [SECURITY.md](../../SECURITY.md) asks.

## The order we recommend

**RECOMMENDED, not approved.** Nothing here needs rebuilding; the architecture holds.

1. **Finish what is begun, without anything new:** GAP-05 (an answer only), then the waiting release (GAP-03, GAP-18).
2. **One product, one order, one refund,** through every system on staging: GAP-01, GAP-02, with real staff (GAP-14).
3. **Goods and people** (GAP-06), and the adviser's answers (GAP-04).
4. **Open Matlao,** then switch things on one at a time by a plan (GAP-07), with the load test before advertising (GAP-12).
5. **Decide before building more:** delivery (GAP-08), outside sellers (GAP-09), dollars (GAP-11).
