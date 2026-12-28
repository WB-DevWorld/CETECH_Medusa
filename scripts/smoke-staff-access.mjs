// Checks who may use Medusa Admin (CM-067): the second sign-in step, staff who were removed, and who can make a
// sign-in. For a NON-production server on this machine, started with AUTH_MFA_ENCRYPTION_KEY and
// STAFF_SECOND_STEP=required. The signed-in admin gets a second step and loses it again at the end. Usage:
//   MEDUSA_URL=http://localhost:9002 MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... [BRIDGE_SECRET_KEY=sk_...] node scripts/smoke-staff-access.mjs
import { createHmac } from "node:crypto"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
if (process.env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base)) throw new Error("Refusing to run: only for a server on this machine")
const email = process.env.MEDUSA_ADMIN_EMAIL, password = process.env.MEDUSA_ADMIN_PASSWORD
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

async function ask(path, { method = "GET", body, token, headers = {} } = {}) {
  const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let data = {}
  try { data = JSON.parse(text) } catch { /* "OK" and the like */ }
  return { status: res.status, data, cookie: res.headers.get("set-cookie")?.split(";")[0] }
}
const post = (path, body, token) => ask(path, { method: "POST", body, token })

/** The code an authenticator app shows (RFC 6238), `steps` half-minutes from now. */
function codeOf(secret, steps = 0) {
  const bits = [...secret.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("")
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + steps))
  const mac = createHmac("sha1", Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(counter).digest()
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0")
}
// A code works once, so each use needs a later half-minute; the server takes one before and one after now.
// Start early in a half-minute, so that all three stay good.
const into = Date.now() % 30_000
if (into > 15_000) await new Promise((done) => setTimeout(done, 30_000 - into))

const signIn = (who = email, pass = password) => post("/auth/user/emailpass", { email: who, password: pass })
const finish = ({ data }, code, method = "totp") => post(`/auth/mfa/challenges/${data.mfa_challenge.id}/verify`, { method, code }, data.token)
async function switchOn(token) {
  const { data } = await post("/auth/mfa/factors", { provider: "totp", label: "Phone" }, token)
  const done = await post(`/auth/mfa/factors/${data.mfa_factor.id}/verify`, { code: codeOf(data.secret, -1) }, token)
  return { secret: data.secret, url: data.otpauth_url, id: data.mfa_factor.id, status: done.status, recovery: done.data.recovery_codes }
}

// Without the second step: the profile, and nothing else.
const { data: { token: first } } = await signIn()
check((await ask("/admin/users/me", { token: first })).status === 200, "without the second step a person sees their own profile")
for (const [method, path] of [["GET", "/admin/orders"], ["GET", "/admin/customers"], ["GET", "/admin/users"], ["POST", "/admin/invites"], ["GET", "/admin/momo"], ["GET", "/ADMIN/orders"], ["GET", "/admin/users/me/../../orders"], ["POST", "/admin/api-keys"], ["GET", "/admin/orders?x=/admin/users/me"]]) {
  const no = await ask(path, { method, token: first, body: method === "POST" ? { email: "x@example.test" } : undefined })
  check(no.status === 403 && /profile/.test(no.data.message), `${method} ${path} is refused, and says what to do`)
}
const session = await ask("/auth/session", { method: "POST", token: first })
check((await ask("/admin/orders", { headers: { cookie: session.cookie } })).status === 403, "a browser session is refused in the same way")

// Switching it on, and signing in with it.
const mine = await switchOn(first)
check(mine.status === 200 && mine.recovery?.length === 10 && /issuer=CETECH/.test(mine.url), "a person switches it on and gets ten recovery codes")
check((await ask("/admin/orders", { token: first })).status === 403, "the sign-in from before stays outside")
const half = await signIn()
check(half.data.mfa_required && (await ask("/admin/users/me", { token: half.data.token })).status === 401, "a right password alone opens nothing any more, the profile neither")
check((await finish(half, "000000")).status === 400, "a wrong code is refused")
const code = codeOf(mine.secret)
const { data: { token } } = await finish(half, code)
check((await ask("/admin/orders?limit=1", { token })).status === 200, "password and code together open Admin")
check((await finish(await signIn(), code)).status === 400, "a code works once")
const saved = await finish(await signIn(), mine.recovery[0], "recovery_code")
check((await ask("/admin/orders?limit=1", { token: saved.data.token })).status === 200, "a recovery code works when the phone is away")
check((await finish(await signIn(), mine.recovery[0], "recovery_code")).status === 400, "and only once")

if (process.env.BRIDGE_SECRET_KEY) {
  const bridge = { authorization: `Basic ${Buffer.from(process.env.BRIDGE_SECRET_KEY + ":").toString("base64")}` }
  check((await ask("/admin/orders?limit=1", { headers: bridge })).status === 200, "the Bridge's key works without a second step")
}

// Who can make a sign-in.
const guest = `staff-${Date.now()}@example.test`, good = "four plain words 7"
const register = (who, pass, actor = "user") => post(`/auth/${actor}/emailpass/register`, { email: who, password: pass })
check((await register(guest, good)).status === 400, "nobody makes a staff sign-in without an invitation")
check((await register(guest, good, "somebody")).status === 400, "nor one of a made-up kind")
const { data: { invite } } = await post("/admin/invites", { email: guest }, token)
check((await register(guest, "short")).status === 400, "a short password is refused")
check((await register(guest, "password123456")).status === 400, "an easy password is refused")
const made = await register(guest, good)
check(made.status === 200, "an invited person makes their sign-in")
const { data: { user } } = await post(`/admin/invites/accept?token=${invite.token}`, { email: guest, first_name: "Smoke", last_name: "Test" }, made.data.token)
check(!!user?.id, "and accepts the invitation")

// Guessing the code. The count is for the person, not for one sign-in.
const theirs = await switchOn((await signIn(guest, good)).data.token)
const answers = []
for (let round = 0; round < 3; round++) {
  const again = await signIn(guest, good)
  for (let i = 0; i < 4; i++) answers.push((await finish(again, "000000")).status)
}
check(answers.every((s) => s >= 400), "wrong codes are refused")
check((await finish(await signIn(guest, good), codeOf(theirs.secret))).status >= 400, "after ten wrong codes even the right one has to wait")

// Somebody who left.
const other = await finish(await signIn(guest, good), theirs.recovery[0], "recovery_code")
check(other.status >= 400, "a recovery code waits as well")

const leaver = `left-${Date.now()}@example.test`
const invited = await post("/admin/invites", { email: leaver }, token)
const signUp = await register(leaver, good)
const { data: { user: gone } } = await post(`/admin/invites/accept?token=${invited.data.invite.token}`, { email: leaver, first_name: "Smoke", last_name: "Left" }, signUp.data.token)
const start = (await signIn(leaver, good)).data.token
const step = await switchOn(start)
const inside = (await finish(await signIn(leaver, good), codeOf(step.secret))).data.token
const { cookie } = await ask("/auth/session", { method: "POST", token: inside })
check((await ask("/admin/orders?limit=1", { headers: { cookie } })).status === 200, "a second staff member works in Admin")
check((await ask(`/admin/users/${gone.id}`, { method: "DELETE", token })).status === 200, "they are removed")
check((await ask("/admin/orders?limit=1", { token: inside })).status === 401, "their sign-in has ended")
check((await ask("/admin/users/me", { headers: { cookie } })).status === 401, "in their browser too")
check((await post("/admin/api-keys", { title: "x", type: "secret" }, inside)).status === 401, "and they make no key")

// Switching it off.
check((await ask(`/auth/mfa/factors/${mine.id}`, { method: "DELETE", token, body: {} })).status === 400, "switching it off asks for a code")
check((await ask(`/auth/mfa/factors/${mine.id}`, { method: "DELETE", token, body: { method: "recovery_code", code: mine.recovery[1] } })).data.mfa_factor?.status === "disabled", "with a code it is switched off")
await ask(`/admin/users/${user.id}`, { method: "DELETE", token })
console.log("Staff access checks passed")
