// Ghana set-up for the commerce core (M-117). Values marked placeholder wait for the owner.
export const GHANA = {
  regionName: "Ghana",
  country: "gh",
  currency: "ghs",
  // VAT 15% + NHIL 2.5% + GETFund 2.5%, each on the net (Ghana, from 1 Jan 2026). Shown as three
  // tax lines by the Ghana tax provider; see src/lib/ghana-tax.ts and docs/handover/GHANA-TAX.md.
  taxProviderId: "tp_ghana_ghana",
} as const

/** The dollar region (CM-037), made only by src/scripts/dollars.ts. The shop picks a region by its currency. */
export const DOLLARS = { regionName: "US dollars", currency: "usd" } as const

/**
 * The ERPNext companies this Medusa starts with (owner, 14 Dec 2026 20:31 UTC).
 * Every product carries metadata.company = code; the Commerce Bridge sets it. Each company
 * has its own stock location, mapped to its ERPNext warehouse and cost centre (placeholders), so its stock and its orders
 * stay apart and go back to the right company. Any company added to ERPNext later is
 * added with src/scripts/add-company.ts; nothing here limits the list to two.
 */
/**
 * Where shoppers collect pickup orders (owner, 23 Dec 2026): CETECH Ghana's shop, the address on
 * cetechbpa.com/gh. Consolidated Businesses still sells the order (CM-024). The CETECH store
 * location has the same address, the shop being CETECH Ghana's own; it matters only if CETECH
 * sells an order itself. A location whose address someone already typed keeps it (company.ts).
 */
export const PICKUP_ADDRESS = "CETECH Ghana, School Junction, Ashaley Botwe"

export const COMPANIES = [
  { code: "cetech", erpnextCompany: "CETECH", location: { name: "CETECH store", address: PICKUP_ADDRESS, city: "Accra", erpnextWarehouse: "Stores - CETECH", erpnextCostCenter: "Main - CETECH" } },
  { code: "cb", erpnextCompany: "Consolidated Businesses", location: { name: "Consolidated Businesses store", address: PICKUP_ADDRESS, city: "Accra", erpnextWarehouse: "Stores - CB", erpnextCostCenter: "Main - CB" } },
] as const
export type CompanyCode = (typeof COMPANIES)[number]["code"]

/**
 * Sales channels. `companies` is the channel's setting: which companies' products the
 * Bridge puts in it, kept in the store's metadata.channel_companies (by channel id). Since CM-024
 * Consolidated Businesses (`cb`) sells every online order, so both storefronts start with `cb`
 * alone; owners of the goods are product tags (CM-025). A fresh seed only: on a running server the
 * setting is kept and changed with src/scripts/channel-company.ts.
 */
export const CHANNELS = [
  { name: "Matlao shop", description: "Sold on matlao.com/shop", apiKeyTitle: "Matlao API", companies: ["cb"] as CompanyCode[], fixed: false },
  { name: "CETECH Next.js shop", description: "CETECH's own Next.js storefront", apiKeyTitle: "CETECH Next.js API", companies: ["cb"] as CompanyCode[], fixed: false },
] as const

export const SHOP = {
  storeName: "CETECH commerce",
  defaultChannel: "Matlao shop",
  paystackProviderId: "pp_matlao-paystack_paystack",
  delivery: { type: "shipping", setName: "Delivery", optionName: "Delivery", code: "delivery", description: "Delivered to your address", price: 30, placeholder: true },
  pickup: { type: "pickup", setName: "Pickup", optionName: "Pick up at the store", code: "pickup", description: "Free. Come yourself or send your own rider once we confirm on WhatsApp that your order is ready, with the exact store or warehouse to collect from (usually CETECH Ghana, School Junction, Ashaley Botwe, Accra). Closed Sundays.", price: 0, placeholder: false },
} as const

/**
 * More delivery services beside SHOP.delivery, from CETECH Ghana's published delivery terms
 * (cetechbpa.com/gh/payment-and-delivery, 9 Apr 2026) and the owner's prices of 23 Dec 2026. Each is a flat-price option on
 * the company's delivery fulfilment set, so the shopper chooses it at checkout like the GHS 30
 * Delivery; staff confirm the address and arrange the trip, as they do today.
 * `freeFrom`: the option costs nothing when the basket's item total (tax-inclusive) is at least
 * this many cedis (Medusa price rule on `item_total`).
 * `earlier`: descriptions we wrote before. When you change a description, move the old one here and
 * run src/scripts/delivery-words.ts on each server: it replaces only these.
 * "No deliveries on Friday 1 January." is for the 2027 holiday only: take it out after that day (issue 52).
 * The plain GHS 30 Delivery stays as it is (CM-007) until the Matlao shop moves to these.
 */
export const DELIVERY_SERVICES = [
  {
    code: "delivery-next-day",
    optionName: "Next-day delivery in Greater Accra",
    description: "Inside Greater Accra, delivered the next working day for orders paid by 5:00 pm. Orders paid after 5:00 pm go one working day later; on a Saturday they still arrive on Monday. We deliver Monday to Saturday. No deliveries on Friday 1 January. Free on orders of GHS 10,000 or more.",
    earlier: ["Inside Greater Accra, delivered the next working day for orders placed by 5:00 pm. Orders after 5:00 pm go a day later. Free on orders of GHS 10,000 or more."],
    price: 50,
    freeFrom: 10000,
  },
  {
    code: "delivery-same-day",
    optionName: "Same-day delivery in Greater Accra",
    description: "Inside Greater Accra, delivered today for orders paid before 3:00 pm from Monday to Saturday; later orders go the next working day, and so do orders paid on a Sunday. We deliver Monday to Saturday. No deliveries on Friday 1 January. Free on orders of GHS 10,000 or more paid before 1:00 pm; a free order paid later goes the next working day.",
    earlier: ["Inside Greater Accra, delivered today for orders paid before 3:00 pm; later orders go the next working day. Free on orders of GHS 10,000 or more paid before 1:00 pm; a free order paid later goes the next working day."],
    price: 80,
    freeFrom: 10000,
  },
  {
    code: "delivery-station",
    optionName: "Outside Greater Accra, by bus",
    description: "GHS 30 takes it to the Accra station you choose (one that sends goods to your area). The station calls you with its fare to you, which you pay them. If you don't agree with the station, we refund you and take the goods back to our warehouse.",
    earlier: [],
    price: 30,
    freeFrom: null,
  },
] as const
