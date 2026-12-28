// Asks this Medusa, as the person who is signed in to the dashboard.
declare const __BACKEND_URL__: string | undefined
export const base = (typeof __BACKEND_URL__ === "string" && __BACKEND_URL__ !== "/" ? __BACKEND_URL__ : "").replace(/\/+$/, "")

export const headers = (): Record<string, string> => {
  const h: Record<string, string> = { accept: "application/json" }
  const jwt = typeof localStorage !== "undefined" ? localStorage.getItem("medusa_auth_token") : null
  if (jwt) h.authorization = `Bearer ${jwt}`
  return h
}

/** GET, or POST when there is a body. A refusal is thrown in Medusa's own words. */
export async function call<T>(path: string, body?: unknown): Promise<T> {
  const h = headers()
  if (body !== undefined) h["content-type"] = "application/json"
  let res: Response
  try {
    res = await fetch(`${base}${path}`, { method: body === undefined ? "GET" : "POST", headers: h, credentials: "include", body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new Error("Medusa could not be reached. Check the connection and try again.")
  }
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) throw new Error("You are signed out. Sign in again, then come back to this page.")
  if (!res.ok) throw new Error(data?.message || `Medusa answered with an error (${res.status}). Try again.`)
  return data as T
}

export const money = (amount: number, currency: string) => `${currency.toUpperCase()} ${amount.toFixed(2)}`
export const when = (v: string | null | undefined) => (v ? new Date(v).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "")
