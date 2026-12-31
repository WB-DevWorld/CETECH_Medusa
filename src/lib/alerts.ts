// Error alerts (docs/handover/MONITORING.md). When an API request ends in a server error (5xx),
// Medusa posts a short message to ALERT_WEBHOOK_URL: a Slack, Discord or Google Chat incoming
// webhook, or an ntfy topic. The same error is sent at most once every 15 minutes, and at most
// 20 messages an hour in all, so a bad hour cannot flood the channel. Off when the URL is empty.
// No customer details, request bodies or headers are sent: method, route, status and what kind of
// error it is. A database error's own text holds the values being saved (names, emails, phones), so
// only its action, table and reason are kept, and anything quoted, an email or a long number is left out.
//
// ops/monitor.mjs formats its messages the same way (alertBody); keep the two in step.
// This file needs no Medusa, so the tests can run it directly.

export type AlertBody = { contentType: string; body: string }

/** The body each kind of webhook expects. */
export function alertBody(url: string, text: string): AlertBody {
  let host = ""
  try {
    host = new URL(url).hostname
  } catch { /* fall through to the default */ }
  if (host === "ntfy.sh" || host.startsWith("ntfy.")) return { contentType: "text/plain; charset=utf-8", body: text }
  if (host.endsWith("discord.com") || host.endsWith("discordapp.com")) return { contentType: "application/json", body: JSON.stringify({ content: text.slice(0, 1900) }) }
  // Slack, Google Chat, Mattermost, Teams workflows and most others read "text".
  return { contentType: "application/json", body: JSON.stringify({ text }) }
}

/**
 * A message about one thing that waits for a person: what, when it happened, and the page in Medusa Admin
 * where it is dealt with (CM-073). The time is in the words, because a phone may show the message much later.
 */
export function notice(text: string, page: string, env: Record<string, string | undefined> = process.env, now = new Date()): string {
  const at = `${now.toISOString().slice(11, 16)}, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(now)}`
  const base = env.MEDUSA_BACKEND_URL?.trim().replace(/\/+$/, "")
  return `[CETECH Medusa ${env.MEDUSA_ENV || "medusa"}] ${text} (${at}, Ghana time)${base ? `\n${base}/app${page}` : ""}`
}

const SAME_ERROR_MS = 15 * 60_000
const HOUR_MS = 60 * 60_000
const MAX_PER_HOUR = 20

export class AlertLimiter {
  private lastSent = new Map<string, number>()
  private sentTimes: number[] = []

  /** True when this error may be sent now (and records it as sent). */
  allow(signature: string, now = Date.now()): boolean {
    this.sentTimes = this.sentTimes.filter((t) => now - t < HOUR_MS)
    const last = this.lastSent.get(signature)
    if (last !== undefined && now - last < SAME_ERROR_MS) return false
    if (this.sentTimes.length >= MAX_PER_HOUR) return false
    this.lastSent.set(signature, now)
    this.sentTimes.push(now)
    if (this.lastSent.size > 500) {
      for (const [sig, t] of this.lastSent) if (now - t >= SAME_ERROR_MS) this.lastSent.delete(sig)
    }
    return true
  }
}

/** The route without ids, so the same failure on different orders counts once. */
export function routeShape(path: string): string {
  const bare = path.split("?")[0]
  return bare
    .split("/")
    .map((part) => (/^[a-z]+_[0-9A-Z]{20,}$/.test(part) || /^[0-9a-f-]{16,}$/i.test(part) || /^\d+$/.test(part) ? ":id" : part))
    .join("/")
}

/** Text without what a person may have typed: quoted values, email addresses and long numbers. */
export function withoutDetails(text: string): string {
  return text
    .replace(/'(?:[^']|'')*'/g, "'…'")
    .replace(/[^\s"'<>()=,;:]+@[^\s"'<>()=,;:]+/g, "[email]")
    .replace(/\+?\d[\d ()-]{6,}\d/g, "[number]")
}

const SQL = /^\s*(insert into|update|delete from|select|with|begin|commit|alter|create)\b/i

export function errorText(error: unknown): string {
  const e = error as { type?: unknown; message?: unknown; name?: unknown; code?: unknown }
  const type = typeof e?.type === "string" ? e.type : typeof e?.name === "string" ? e.name : "error"
  const message = typeof e?.message === "string" ? e.message : String(error)
  const sql = message.match(SQL)
  if (!sql) return `${type}: ${withoutDetails(message.split("\n")[0]).slice(0, 300)}`
  // MikroORM writes "<statement with its values> - <reason>". The values can hold anything, also " - ",
  // so the reason is only named by PostgreSQL's code, or when it is one of the usual lost connections.
  const table = message.match(/\b(?:into|update|from)\s+(?:"public"\.)?"(\w+)"/i)?.[1]
  const lost = message.match(/(Connection terminated[a-z ]*|connection timeout|ECONNREFUSED|ECONNRESET|the database system is [a-z ]+|read-only transaction|deadlock detected|too many clients)[^'"]*$/i)?.[1]
  const code = typeof e?.code === "string" && /^[0-9A-Z]{5}$/.test(e.code) ? `code ${e.code}` : undefined
  return `${type}: database, ${sql[1].toLowerCase()}${table ? ` ${table}` : ""}: ${lost ?? code ?? "see the log"}`
}

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<unknown>

/** Sends one alert; true when the channel took it. Never throws: a broken alert channel must not break a request. */
export async function sendAlert(url: string | undefined, text: string, fetchImpl: Fetch = fetch as unknown as Fetch): Promise<boolean> {
  if (!url) return false
  try {
    const { contentType, body } = alertBody(url, text)
    const answer = await fetchImpl(url, { method: "POST", headers: { "content-type": contentType }, body, signal: AbortSignal.timeout(5000) })
    return (answer as { ok?: boolean } | undefined)?.ok !== false
  } catch {
    return false
  }
}
