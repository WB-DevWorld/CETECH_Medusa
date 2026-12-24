// The Commerce Bridge's limited admin access (Bridge PRs 32, 34 and 36).
//
// Free Medusa has no scoped API keys: a secret key acts with all the rights of the admin user
// who made it. So the Bridge gets its own admin user, marked in its metadata, which cannot sign
// in (it has no password), and a secret key made for that user by `src/scripts/bridge-access.ts`.
// Every admin request made as that user (by its key, or by any key titled "Commerce Bridge")
// is held to the list below by `src/api/middlewares.ts`. Anything else answers 403.
//
// The list is exactly what the Bridge's Medusa client (`cetech_commerce_bridge/medusa/client.py`,
// read 18 Dec 2026 on PR 36's branch) reads and writes. If the Bridge needs a new address, it is
// added here, with a test, in this repository.
//
// This file needs no Medusa, so the tests can run it directly.

export const BRIDGE_USER_EMAIL = "commerce-bridge@bridge.invalid"
export const BRIDGE_METADATA_FLAG = "commerce_bridge"
export const BRIDGE_KEY_TITLE = "Commerce Bridge"

const ID = "[A-Za-z0-9]{1,60}"
const id = (prefix: string) => `${prefix}_${ID}`

type Rule = { method: "GET" | "POST"; path: RegExp; why: string }

const rule = (method: Rule["method"], shape: string, why: string): Rule => ({
  method,
  path: new RegExp(`^/admin/${shape}$`),
  why,
})

export const BRIDGE_RULES: readonly Rule[] = [
  // Reading (connection test, stock, orders, products).
  rule("GET", "regions", "connection test: the store's currency"),
  rule("GET", "stores", "the store's channel_companies metadata"),
  rule("GET", "stock-locations", "which company and warehouse each location is"),
  rule("GET", "sales-channels", "sales channels for new products"),
  rule("GET", "shipping-profiles", "the default shipping profile for new products"),
  rule("GET", `shipping-options/${id("so")}`, "the location an order's delivery sends from"),
  rule("GET", "inventory-items", "stock levels"),
  rule("GET", `inventory-items/${id("iitem")}`, "one item's stock levels"),
  rule("GET", "reservations", "where Medusa holds each order line"),
  rule("GET", "orders", "paid orders to make into draft Sales Orders"),
  rule("GET", `orders/${id("order")}`, "one order with its fulfilments"),
  rule("GET", "products", "products by external_id or SKU"),
  rule("GET", `products/${id("prod")}`, "one product with its variants"),
  // Writing.
  rule("POST", `inventory-items/${id("iitem")}/location-levels/${id("sloc")}`, "set stocked_quantity"),
  rule("POST", `inventory-items/${id("iitem")}/location-levels`, "a nought stock level for a variant it made"),
  rule("POST", `orders/${id("order")}/fulfillments`, "what ERPNext delivered, as a fulfilment"),
  rule("POST", "products", "make a product from the PIM"),
  rule("POST", `products/${id("prod")}`, "change a product's words, pictures, channels, metadata"),
  rule("POST", `products/${id("prod")}/variants`, "make a variant"),
  rule("POST", `products/${id("prod")}/variants/${id("variant")}`, "change a variant and its price"),
  rule("POST", `products/${id("prod")}/options/${id("opt")}`, "add a value to a product's choice"),
  // Tax (ERPNext is the only source): one company's VAT, NHIL and GETFund lines and its on/off state.
  rule("GET", "bridge/tax-lines", "read back the tax lines Medusa holds for each company"),
  rule("POST", "bridge/tax-lines", "set one company's tax lines from ERPNext"),
  // The day's dollar rate (CM-036). The key never gets POST regions: that also changes countries and payment methods.
  rule("GET", "bridge/exchange-rate", "read back the dollar rate Medusa holds"),
  rule("POST", "bridge/exchange-rate", "set the day's dollar rate from ERPNext"),
]

const PRODUCT_UPDATE = new RegExp(`^/admin/products/${id("prod")}$`)

export type Verdict = { allowed: true } | { allowed: false; reason: string }

/** The path of a request without its query string or a trailing slash. */
export function pathOf(url: string): string {
  const path = String(url || "").split("?")[0].split("#")[0]
  return path.length > 1 ? path.replace(/\/+$/, "") : path
}

/**
 * Whether the Bridge may make this admin request. `url` is the full original URL
 * (`/admin/...?...`); `body` is the parsed JSON body, if any.
 */
export function bridgeMayCall(method: string, url: string, body?: unknown): Verdict {
  const verb = String(method || "").toUpperCase()
  const path = pathOf(url)
  // Encoded characters, dot segments and doubled slashes are never part of a Bridge address.
  if (/%|\/\.{1,2}(\/|$)|\/\//.test(path)) {
    return { allowed: false, reason: "The Commerce Bridge's key may not use this address." }
  }
  const verbs = verb === "HEAD" ? ["GET"] : [verb]
  const match = BRIDGE_RULES.find((r) => verbs.includes(r.method) && r.path.test(path))
  if (!match) {
    return { allowed: false, reason: `The Commerce Bridge's key may not ${verb} ${path}.` }
  }
  // A product's change never carries its variants (Medusa deletes those left out) or a status
  // (only the shop's administrator publishes or unpublishes). The Bridge holds itself to this too.
  if (verb === "POST" && PRODUCT_UPDATE.test(path) && body && typeof body === "object") {
    const extra = ["variants", "status"].filter((k) => k in (body as Record<string, unknown>))
    if (extra.length) {
      return { allowed: false, reason: `The Commerce Bridge's key may not change a product's ${extra.join(" or ")}.` }
    }
  }
  return { allowed: true }
}

/** True for the Bridge's own admin user (its metadata carries the flag). */
export function isBridgeUser(user: { metadata?: unknown } | null | undefined): boolean {
  const metadata = user?.metadata
  return !!metadata && typeof metadata === "object" && (metadata as Record<string, unknown>)[BRIDGE_METADATA_FLAG] === true
}

/** True for a secret key that belongs to the Bridge: made for its user, or titled for it. */
export function isBridgeKey(key: { title?: string | null } | null | undefined, creator: { metadata?: unknown } | null | undefined): boolean {
  const title = String(key?.title ?? "").trim().toLowerCase()
  return title.startsWith(BRIDGE_KEY_TITLE.toLowerCase()) || isBridgeUser(creator)
}
