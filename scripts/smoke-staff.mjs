// Checks the limits on wrong staff passwords, the longest list a shop may read, and the record of staff
// changes (CM-049), on a NON-production server started on this machine. It uses up the sign-in attempts of
// the addresses it makes up, for 15 minutes, never those of the address it runs from. Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... [BRIDGE_SECRET_KEY=sk_...] node scripts/smoke-staff.mjs
import { randomInt } from "node:crypto"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
if (process.env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base)) throw new Error("Refusing to run: only for a server on this machine")
const email = process.env.MEDUSA_ADMIN_EMAIL, password = process.env.MEDUSA_ADMIN_PASSWORD
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

async function ask(path, { method = "GET", body, headers = {}, from } = {}) {
  // Nothing stands before a local server, so this script says what the proxy would: the caller's address.
  const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(from ? { "x-forwarded-for": from } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let data = {}
  try { data = JSON.parse(text) } catch { /* "Created" and the like */ }
  return { status: res.status, data, wait: Number(res.headers.get("retry-after")) }
}
const place = () => `2001:db8:${randomInt(65536).toString(16)}:${randomInt(65536).toString(16)}::1`
const signIn = (from, over = {}) => ask(over.path ?? "/auth/user/emailpass", { method: "POST", from, body: { email, password, ...over } })

// Wrong passwords.
const stranger = place(), staff = place()
check((await signIn(staff)).status === 200, "the right password signs in")
const tried = []
for (let i = 0; i < 12; i++) tried.push((await signIn(stranger, { password: "wrong", path: i % 2 ? "/auth/%75ser/emailpass" : undefined })).status)
check(tried.join() === [...Array(10).fill(401), 429, 429].join(), `ten wrong passwords, then 429: ${tried.join(" ")}`)
const refused = await signIn(stranger)
check(refused.status === 429 && refused.wait > 0 && refused.wait <= 900 && /Wait \d+ minutes?/.test(refused.data.message), `it says how long to wait: ${refused.wait} s, "${refused.data.message}"`)
check((await signIn(staff)).status === 200, "the staff member still signs in from another address")
const together = await Promise.all(Array.from({ length: 30 }, () => signIn("2001:db8:ffff:" + tried.length + "::9", { email: `nobody-${stranger}@example.test`, password: "wrong" })))
check(together.filter((a) => a.status === 401).length === 10, "thirty at the same moment: ten are tried")
const spoofed = place()
for (let i = 0; i < 10; i++) await signIn(`192.0.2.${i}, ${spoofed}`, { password: "wrong" })
check((await signIn(`192.0.2.99, ${spoofed}`)).status === 429, "only the address our own proxy adds counts")
const asker = place()
const resets = []
for (let i = 0; i < 6; i++) resets.push((await ask("/auth/user/emailpass/reset-password", { method: "POST", from: asker, body: { identifier: `nobody-${asker}@example.test` } })).status)
check(resets.join() === "201,201,201,201,201,429", `five requests for a new password, then 429: ${resets.join(" ")}`)

// The longest list.
const store = { "x-publishable-api-key": process.env.MEDUSA_PUBLISHABLE_KEY }
for (const path of ["products", "product-categories", "collections"]) {
  check((await ask(`/store/${path}?limit=500&fields=id`, { headers: store })).status === 200, `${path}: a list of 500 is given`)
  check((await ask(`/store/${path}?limit=501&fields=id`, { headers: store })).status === 400, `${path}: a list of 501 is refused`)
}
check((await ask("/store/products?limit=-1", { headers: store })).status === 400, "a list below 0 is refused, not an error")

// Staff open a return, not a shop.
for (const path of ["/store/returns", "/store/returns/", "/STORE/RETURNS"]) {
  const no = await ask(path, { method: "POST", headers: store, body: { order_id: "order_x", items: [{ id: "x", quantity: 1 }], return_shipping: { option_id: "x" } } })
  check(no.status === 400 && no.data.type === "not_allowed", `${path}: a return is not opened from a shop`)
}

// The record of staff changes.
const { data: { token } } = await signIn(staff)
const admin = { authorization: `Bearer ${token}` }
const record = async (query = "") => {
  await new Promise((done) => setTimeout(done, 500))
  return (await ask(`/admin/staff-changes${query}`, { headers: admin })).data
}
const before = (await record()).count
const { data: { product_tag: tag } } = await ask("/admin/product-tags", { method: "POST", headers: admin, body: { value: `smoke-${Date.now()}` } })
await ask(`/admin/product-tags/${tag.id}`, { method: "POST", headers: admin, body: { value: `smoke-typed-${Date.now()}` } })
await ask("/admin/product-tags", { method: "POST", headers: admin, body: {} })
await ask(`/admin/product-tags/${tag.id}`, { method: "DELETE", headers: admin })
const { staff_changes: rows, count } = await record(`?object_id=${tag.id}`)
check(count === 3 && rows.every((r) => r.who === email && r.object_id === tag.id), "made, changed and deleted: three records with who and which item")
check(rows.map((r) => `${r.method} ${r.route}`).join() === "DELETE /admin/product-tags/:id,POST /admin/product-tags/:id,POST /admin/product-tags", "newest first, addresses without ids")
check((await record()).count === before + 3, "a refused request is not recorded")
check(!/smoke-/.test(JSON.stringify(rows)), "nothing that was typed is in the record")
check((await ask("/admin/staff-changes")).status === 401, "only staff read the record")
if (process.env.BRIDGE_SECRET_KEY) {
  const bridge = { authorization: `Basic ${Buffer.from(process.env.BRIDGE_SECRET_KEY + ":").toString("base64")}` }
  const { data: { product } } = await ask("/admin/products", { method: "POST", headers: bridge, body: { title: "Smoke test, staff (not for sale)", handle: `smoke-staff-${Date.now()}`, status: "draft", options: [{ title: "Size", values: ["One"] }] } })
  check((await ask(`/admin/products/${product.id}`, { method: "POST", headers: bridge, body: { subtitle: "Smoke test" } })).status === 200, "the Bridge's key writes as before")
  check((await record()).count === before + 3, "the Bridge's writes are not recorded")
  check((await ask("/admin/staff-changes", { headers: bridge })).status === 403, "the Bridge's key may not read the record")
  check((await ask(`/admin/products/${product.id}`, { method: "DELETE", headers: admin })).status === 200, "tidied up")
}
console.log("Staff checks passed")
