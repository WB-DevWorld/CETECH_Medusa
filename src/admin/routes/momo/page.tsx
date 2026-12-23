import { defineRouteConfig } from "@medusajs/admin-sdk"
import { CreditCard } from "@medusajs/icons"
import { Alert, Badge, Button, Container, Heading, Table, Text } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"

// MoMo payments (CM-033): staff check each manual Mobile Money payment against the MoMo
// account's own statement (never the screenshot alone), then Confirm (the order is paid) or
// Reject with a reason (the order is cancelled and its stock goes back on sale).

declare const __BACKEND_URL__: string | undefined
const base = (typeof __BACKEND_URL__ === "string" && __BACKEND_URL__ !== "/" ? __BACKEND_URL__ : "").replace(/\/+$/, "")

type Row = {
  id: string; status: string; transaction_id: string | null; submitted_at: string | null; expires_at: string; extended: boolean
  decided_at: string | null; reason: string | null; has_proof: boolean
  order: { id: string; display_id: number | null; email: string | null; total: number; status: string } | null
}

const headers = (): Record<string, string> => {
  const h: Record<string, string> = { accept: "application/json" }
  const jwt = typeof localStorage !== "undefined" ? localStorage.getItem("medusa_auth_token") : null
  if (jwt) h.authorization = `Bearer ${jwt}`
  return h
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const h = headers()
  if (body !== undefined) h["content-type"] = "application/json"
  const res = await fetch(`${base}${path}`, { method: body === undefined ? "GET" : "POST", headers: h, credentials: "include", body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.message || `HTTP ${res.status}`)
  return data as T
}

const when = (v: string | null) => (v ? new Date(v).toLocaleString() : "")
const COLOURS: Record<string, "orange" | "blue" | "green" | "red" | "grey"> = { submitted: "orange", awaiting_payment: "blue", confirmed: "green", rejected: "red", expired: "grey" }
const FILTERS = [["submitted", "To check"], ["awaiting_payment", "Waiting for the shopper"], ["", "All"]] as const

const MomoPage = () => {
  const [filter, setFilter] = useState<string>("submitted")
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [picture, setPicture] = useState<{ id: string; url: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setRows((await call<{ momo_payments: Row[] }>(`/admin/momo${filter ? `?status=${filter}` : ""}`)).momo_payments)
      setError(null)
    } catch (e) { setError((e as Error).message) }
  }, [filter])
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t) }, [load])

  const show = async (id: string) => {
    try {
      const res = await fetch(`${base}/admin/momo/${id}/proof`, { headers: headers(), credentials: "include" })
      if (!res.ok) throw new Error(`Screenshot: HTTP ${res.status}`)
      if (picture) URL.revokeObjectURL(picture.url)
      setPicture({ id, url: URL.createObjectURL(await res.blob()) })
    } catch (e) { setError((e as Error).message) }
  }
  const act = async (row: Row, action: "confirm" | "reject") => {
    let body: Record<string, string> = {}
    if (action === "confirm") {
      if (!window.confirm(`Confirm order ${row.order?.display_id ?? ""}: GHS ${row.order?.total} with transaction ${row.transaction_id}? Only if you saw this money arrive in the MoMo account.`)) return
    } else {
      const reason = window.prompt("Why is this payment rejected? The shopper sees this.", "The payment did not arrive in our MoMo account.")
      if (!reason) return
      body = { reason }
    }
    setBusy(row.id)
    try { await call(`/admin/momo/${row.id}/${action}`, body); await load() } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h1">MoMo payments</Heading>
          <Text size="small" className="text-ui-fg-subtle">Check each payment in the MoMo account's statement, not only the screenshot. Confirm makes the order paid; Reject cancels it.</Text>
        </div>
        <div className="flex gap-2">
          {FILTERS.map(([value, label]) => <Button key={value} size="small" variant={filter === value ? "primary" : "secondary"} onClick={() => setFilter(value)}>{label}</Button>)}
        </div>
      </div>
      {error && <div className="px-6 py-4"><Alert variant="error">{error}</Alert></div>}
      <div className="px-6 py-4">
        {rows.length === 0 ? <Text>No payments here.</Text> : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Order</Table.HeaderCell><Table.HeaderCell>Amount</Table.HeaderCell><Table.HeaderCell>Transaction ID</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell>Sent</Table.HeaderCell><Table.HeaderCell></Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {rows.map((row) => (
                <Table.Row key={row.id}>
                  <Table.Cell>{row.order ? <a className="text-ui-fg-interactive" href={`/app/orders/${row.order.id}`}>#{row.order.display_id}</a> : "gone"}<br /><Text size="small" className="text-ui-fg-subtle">{row.order?.email}</Text></Table.Cell>
                  <Table.Cell>GHS {row.order?.total}</Table.Cell>
                  <Table.Cell>{row.transaction_id ?? ""}</Table.Cell>
                  <Table.Cell><Badge color={COLOURS[row.status] ?? "grey"}>{row.status.replace("_", " ")}</Badge>{row.reason && <Text size="small">{row.reason}</Text>}</Table.Cell>
                  <Table.Cell>{row.submitted_at ? when(row.submitted_at) : `Hold ends ${when(row.expires_at)}`}</Table.Cell>
                  <Table.Cell>
                    <div className="flex gap-2">
                      {row.has_proof && <Button size="small" variant="secondary" onClick={() => show(row.id)}>Screenshot</Button>}
                      {row.status === "submitted" && <Button size="small" disabled={busy === row.id} onClick={() => act(row, "confirm")}>Confirm</Button>}
                      {(row.status === "submitted" || row.status === "awaiting_payment") && <Button size="small" variant="danger" disabled={busy === row.id} onClick={() => act(row, "reject")}>Reject</Button>}
                    </div>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>
      {picture && (
        <div className="px-6 py-4">
          <div className="flex items-center justify-between"><Heading level="h2">Screenshot</Heading><Button size="small" variant="secondary" onClick={() => { URL.revokeObjectURL(picture.url); setPicture(null) }}>Close</Button></div>
          <img src={picture.url} alt="The shopper's MoMo payment screenshot" style={{ maxWidth: "100%", maxHeight: 700 }} />
        </div>
      )}
    </Container>
  )
}

export const config = defineRouteConfig({ label: "MoMo payments", icon: CreditCard })

export default MomoPage
