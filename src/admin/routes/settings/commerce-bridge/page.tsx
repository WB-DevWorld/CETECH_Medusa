import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Key } from "@medusajs/icons"
import { Alert, Badge, Button, Container, Copy, Heading, Table, Text } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"

// Settings, Commerce Bridge: make, replace and revoke the Commerce Bridge's secret key from
// the dashboard (src/api/admin/bridge-access). The key is made for the Bridge's own user, never
// for the person pressing the button, so the allow-list always holds it. Its value is shown once.

declare const __BACKEND_URL__: string | undefined

type KeyView = { id: string; redacted: string; created_at: string | null; last_used_at: string | null }
type Status = { user: { id: string; email: string } | null; email: string; keys: KeyView[]; allowed: { method: string; path: string; why: string }[] }

const base = (typeof __BACKEND_URL__ === "string" && __BACKEND_URL__ !== "/" ? __BACKEND_URL__ : "").replace(/\/+$/, "")

async function call<T>(path: string, method: "GET" | "POST" = "GET"): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" }
  const jwt = typeof localStorage !== "undefined" ? localStorage.getItem("medusa_auth_token") : null
  if (jwt) headers.authorization = `Bearer ${jwt}`
  if (method === "POST") headers["content-type"] = "application/json"
  const res = await fetch(`${base}${path}`, { method, headers, credentials: "include", body: method === "POST" ? "{}" : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.message || `HTTP ${res.status}`)
  return data as T
}

const when = (value: string | null) => (value ? new Date(value).toLocaleString() : "")

const CommerceBridgePage = () => {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState<{ token: string; redacted: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setStatus(await call<Status>("/admin/bridge-access"))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const makeKey = async () => {
    const replacing = (status?.keys.length ?? 0) > 0
    if (replacing && !window.confirm("Make a new key for the Commerce Bridge? The old key keeps working until you revoke it below.")) return
    setBusy(true)
    try {
      const { key, token } = await call<{ key: KeyView; token: string }>("/admin/bridge-access/keys", "POST")
      setShown({ token, redacted: key.redacted })
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (key: KeyView) => {
    if (!window.confirm(`Revoke ${key.redacted}? The Bridge stops working with it at once.`)) return
    setBusy(true)
    try {
      await call(`/admin/bridge-access/keys/${encodeURIComponent(key.id)}/revoke`, "POST")
      if (shown?.redacted === key.redacted) setShown(null)
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h2">Commerce Bridge</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            The key the Commerce Bridge uses to send products, prices, stock and fulfilments, and to read orders. It can do only that. Use this page to replace a lost key or rotate it; making a new key never switches off the one the Bridge uses now.
          </Text>
        </div>
        <Button size="small" variant={status?.keys.length ? "secondary" : "primary"} isLoading={busy} onClick={makeKey}>
          {status?.keys.length ? "Make a new key (the old one keeps working)" : "Make the Bridge's key"}
        </Button>
      </div>

      {error && (
        <div className="px-6 py-4">
          <Alert variant="error">{error}</Alert>
        </div>
      )}

      {shown && (
        <div className="flex flex-col gap-y-3 px-6 py-4">
          <Alert variant="warning">
            Copy this key now. It is shown only once and is not kept anywhere. Paste it into the Bridge's Store Connection, under Medusa Secret API Key, and set What the Key May Do to Read and Write.
          </Alert>
          <div className="flex items-center gap-x-2 rounded-md border px-3 py-2">
            <code className="txt-compact-small break-all font-mono">{shown.token}</code>
            <Copy content={shown.token} />
          </div>
          <div>
            <Button size="small" variant="secondary" onClick={() => setShown(null)}>I have copied it</Button>
          </div>
        </div>
      )}

      <div className="px-6 py-4">
        <Text size="small" weight="plus">Live keys</Text>
        {!status ? (
          <Text size="small" className="text-ui-fg-subtle">Loading…</Text>
        ) : status.keys.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle">None yet. The Bridge cannot reach this Medusa until a key is made and typed into it.</Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Key</Table.HeaderCell>
                <Table.HeaderCell>Made</Table.HeaderCell>
                <Table.HeaderCell />
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {status.keys.map((key) => (
                <Table.Row key={key.id}>
                  <Table.Cell><code>{key.redacted}</code></Table.Cell>
                  <Table.Cell>{when(key.created_at)}</Table.Cell>
                  <Table.Cell className="text-right">
                    <Button size="small" variant="danger" disabled={busy} onClick={() => revoke(key)}>Revoke</Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
        <Text size="small" className="text-ui-fg-subtle mt-2">
          To replace a key: make a new one, type it into the Bridge, check the Bridge's connection test, then revoke the old one here.
        </Text>
      </div>

      {status && (
        <div className="px-6 py-4">
          <Text size="small" weight="plus">What the key may do</Text>
          <Text size="small" className="text-ui-fg-subtle">
            It acts as the Bridge's own user ({status.email}), which has no password. Every other address answers "not allowed".
          </Text>
          <ul className="mt-2 flex flex-col gap-y-1">
            {status.allowed.map((rule) => (
              <li key={`${rule.method} ${rule.path}`} className="flex items-center gap-x-2">
                <Badge size="2xsmall">{rule.method}</Badge>
                <code className="txt-compact-small">{rule.path}</code>
                <Text size="small" className="text-ui-fg-subtle">{rule.why}</Text>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Container>
  )
}

export const config = defineRouteConfig({ label: "Commerce Bridge", icon: Key })

export default CommerceBridgePage
