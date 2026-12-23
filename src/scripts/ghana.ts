// Ghana set-up for the commerce core (M-117). Values marked placeholder wait for the owner.
export const GHANA = {
  regionName: "Ghana",
  country: "gh",
  currency: "ghs",
  // VAT 15% + NHIL 2.5% + GETFund 2.5%, each on the net (Ghana, from 1 Jan 2026). Shown as three
  // tax lines by the Ghana tax provider; see src/lib/ghana-tax.ts and docs/handover/GHANA-TAX.md.
  taxProviderId: "tp_ghana_ghana",
} as const

/**
 * The ERPNext companies this Medusa starts with (owner, 14 Dec 2026 20:31 UTC).
 * Every product carries metadata.company = code; the Commerce Bridge sets it. Each company
 * has its own stock location, mapped to its ERPNext warehouse and cost centre (placeholders), so its stock and its orders
 * stay apart and go back to the right company. Any company added to ERPNext later is
 * added with src/scripts/add-company.ts; nothing here limits the list to two.
 */
/**
 * Where shoppers collect pickup orders (owner, 23 Dec 2026): CETECH Ghana's shop, the address on
 * cetechbpa.com/gh. Consolidated Businesses still sells the order (CM-024).
 */
export const PICKUP_ADDRESS = "CETECH Ghana, School Junction, Ashaley Botwe"

export const COMPANIES = [
  { code: "cetech", erpnextCompany: "CETECH", location: { name: "CETECH store", address: "To be confirmed", city: "Accra", erpnextWarehouse: "Stores - CETECH", erpnextCostCenter: "Main - CETECH" } },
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
  pickup: { type: "pickup", setName: "Pickup", optionName: "Pick up at the store", code: "pickup", description: "Collect it free at CETECH Ghana, School Junction, Ashaley Botwe, Accra, once we tell you it is ready (usually 3 to 24 hours; closed Sundays)", price: 0, placeholder: false },
} as const

/**
 * More delivery services beside SHOP.delivery, from CETECH Ghana's published delivery terms
 * (cetechbpa.com/gh/payment-and-delivery, last updated 9 Apr 2026). Each is a flat-price option on
 * the company's delivery fulfilment set, so the shopper chooses it at checkout like the GHS 30
 * Delivery; staff confirm the address and arrange the trip, as they do today.
 * `freeFrom`: the option costs nothing when the basket's item total (tax-inclusive) is at least
 * this many cedis (Medusa price rule on `item_total`).
 * The plain GHS 30 Delivery stays as it is (CM-007) until the Matlao shop moves to these.
 */
export const DELIVERY_SERVICES = [
  {
    code: "delivery-accra",
    optionName: "Greater Accra delivery",
    description: "Inside Greater Accra, 4 to 5 working days. Free on orders of GHS 10,000 or more.",
    price: 25,
    freeFrom: 10000,
  },
  {
    code: "delivery-station",
    optionName: "Outside Greater Accra, by bus",
    description: "We take it to the bus or courier station in Accra for GHS 30, usually within 2 to 3 working days. We call you with the fare to your town, which you pay to the driver, and send you the driver's name, number and car.",
    price: 30,
    freeFrom: null,
  },
] as const
