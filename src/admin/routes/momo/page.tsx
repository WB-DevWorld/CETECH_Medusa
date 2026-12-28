import { defineRouteConfig } from "@medusajs/admin-sdk"
import { CreditCard } from "@medusajs/icons"
import { useQueryClient } from "@tanstack/react-query"
import { Alert, Badge, Button, Checkbox, Container, Heading, Label, Text, Textarea } from "@medusajs/ui"
import { useCallback, useEffect, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { base, call, headers, money, when } from "../../lib/call"

// MoMo payments (CM-033, guided since CM-059): staff check each manual Mobile Money payment against the
// MoMo account's own statement, never the screenshot alone. One payment at a time, screenshot beside the
// facts; Confirm makes the order paid, and the next payment to check opens by itself. The open payment
// and the list's choice are in the address, so a refresh, Back or a link from an order keeps the place.

type Row = {
  id: string; status: string; transaction_id: string | null; submitted_at: string | null; expires_at: string; extended: boolean
  decided_at: string | null; reason: string | null; has_proof: boolean
  /** Other orders with the same transaction ID, where the server says so (CM-050). */
  same_id?: { order: string; status: string; cancelled: boolean }[]
  order: { id: string; display_id: number | null; email: string | null; total: number; status: string } | null
}

const STATUS: Record<string, { label: string; color: "orange" | "blue" | "green" | "red" | "grey" }> = {
  submitted: { label: "To check", color: "orange" }, awaiting_payment: { label: "Waiting for the customer", color: "blue" },
  confirmed: { label: "Confirmed", color: "green" }, rejected: { label: "Rejected", color: "red" }, expired: { label: "Ran out of time", color: "grey" },
}
const FILTERS = [["submitted", "To check"], ["awaiting_payment", "Waiting for the customer"], ["all", "All"]] as const
const REASONS = ["The payment did not arrive in our MoMo account.", "The amount that arrived is not the order's amount.", "The transaction ID is not in our MoMo account."]
const number = (row: Row) => (row.order ? `Order #${row.order.display_id}` : "An order that is gone")
const total = (row: Row) => (row.order ? money(row.order.total, "ghs") : "")
const sameId = (row: Row) => `Same ID as ${(row.same_id ?? []).map((o) => `order #${o.order} (${o.cancelled ? "confirmed, then cancelled" : o.status === "confirmed" ? "already confirmed" : "also waiting"})`).join(", ")}. One payment pays for one order: check whose money it is.`
/** The oldest first: that customer has waited longest. */
const toCheck = (rows: Row[]) => rows.filter((r) => r.status === "submitted").sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at)))

const Screenshot = ({ id }: { id: string }) => {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let made: string | null = null, gone = false
    setError(false)
    fetch(`${base}/admin/momo/${id}/proof`, { headers: headers(), credentials: "include" })
      .then(async (res) => { if (!res.ok) throw new Error(); const blob = await res.blob(); if (gone) return; made = URL.createObjectURL(blob); setUrl(made) })
      .catch(() => { if (!gone) setError(true) })
    return () => { gone = true; if (made) URL.revokeObjectURL(made) }
  }, [id, tries])
  if (error) return <Text size="small" role="alert">The screenshot could not be opened. <button type="button" className="underline" onClick={() => setTries((n) => n + 1)}>Try again</button></Text>
  if (!url) return <Text size="small" className="text-ui-fg-subtle">Opening the screenshot…</Text>
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="The customer's MoMo screenshot. Opens larger." style={{ maxWidth: "100%", maxHeight: 520 }} /></a>
}

const Check = ({ row, place, onDecided, onBack }: { row: Row; place: string; onDecided: (row: Row, words: string) => Promise<void>; onBack: () => void }) => {
  const [seen, setSeen] = useState(false)
  const [right, setRight] = useState(false)
  const [refusing, setRefusing] = useState(false)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])

  const decide = async (action: "confirm" | "reject") => {
    setBusy(true)
    setError(null)
    try {
      const { warning } = await call<{ warning?: string }>(`/admin/momo/${row.id}/${action}`, action === "reject" ? { reason: reason.trim() } : {})
      await onDecided(row, `${action === "confirm" ? `${number(row)} is paid. It is packed in ERPNext next.` : `${number(row)} is cancelled and its stock is back on sale. The shop shows the customer your reason.`}${warning ? ` ${warning}` : ""}`)
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  const status = STATUS[row.status]
  const open = row.status === "submitted"

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-col gap-1 px-6 py-4">
        <div><Button size="small" variant="transparent" className="-ml-2" onClick={onBack}>← Back to the list</Button></div>
        <div className="flex flex-wrap items-center gap-2"><h1 ref={heading} tabIndex={-1} className="h1-core outline-none">{number(row)}: {total(row)}</h1><Badge size="small" color={status?.color ?? "grey"}>{status?.label ?? row.status}</Badge>{place && <Text size="small" className="text-ui-fg-subtle">{place}</Text>}</div>
        {!!row.same_id?.length && <Alert variant="warning">{sameId(row)}</Alert>}
      </div>
      <div className="grid gap-6 px-6 py-4 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-ui-fg-subtle">Transaction ID</dt><dd className="break-all font-medium">{row.transaction_id ?? "Not sent yet"}</dd>
            <dt className="text-ui-fg-subtle">Amount to find</dt><dd className="font-medium">{total(row)}</dd>
            <dt className="text-ui-fg-subtle">Customer</dt><dd className="break-all">{row.order?.email ?? ""}</dd>
            <dt className="text-ui-fg-subtle">{row.submitted_at ? "Sent" : "Time ends"}</dt><dd>{when(row.submitted_at ?? row.expires_at)}</dd>
            {row.decided_at && <><dt className="text-ui-fg-subtle">Decided</dt><dd>{when(row.decided_at)}</dd></>}
            {row.reason && <><dt className="text-ui-fg-subtle">Reason</dt><dd>{row.reason}</dd></>}
          </dl>
          {row.order && <Text size="small"><Link className="text-ui-fg-interactive" to={`/orders/${row.order.id}`}>Open the order</Link></Text>}
          {row.status === "awaiting_payment" && <Text size="small">Nothing to do yet: the customer still has time to send the transaction ID. If they don't, the order cancels itself.</Text>}
          {open && !refusing && (
            <fieldset className="flex flex-col gap-3" disabled={busy}>
              <legend className="mb-2 text-sm font-medium">Open the MoMo account's own statement, then tick what you see there. The screenshot alone is not enough.</legend>
              <div className="flex items-start gap-2"><Checkbox id="seen" checked={seen} onCheckedChange={(v) => setSeen(v === true)} /><Label htmlFor="seen" size="small">This transaction ID is in our MoMo account</Label></div>
              <div className="flex items-start gap-2"><Checkbox id="right" checked={right} onCheckedChange={(v) => setRight(v === true)} /><Label htmlFor="right" size="small">Exactly {total(row)} arrived with it</Label></div>
              <div className="flex flex-wrap gap-2">
                <Button size="small" disabled={!seen || !right} isLoading={busy} onClick={() => decide("confirm")}>Confirm: the order is paid</Button>
                <Button size="small" variant="secondary" onClick={() => setRefusing(true)}>Something is wrong</Button>
              </div>
              {(!seen || !right) && <Text size="small" className="text-ui-fg-subtle">Tick both to confirm.</Text>}
            </fieldset>
          )}
          {open && refusing && (
            <fieldset className="flex flex-col gap-3" disabled={busy}>
              <legend className="mb-2 text-sm font-medium">What is wrong? The customer sees these words.</legend>
              <div className="flex flex-col items-start gap-2">{REASONS.map((r) => <Button key={r} size="small" variant="secondary" aria-pressed={reason === r} className="h-auto whitespace-normal text-left" onClick={() => setReason(r)}>{r}</Button>)}</div>
              <Label htmlFor="reason" size="small">Your words</Label>
              <Textarea id="reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
              <Text size="small">This cancels {number(row).toLowerCase()} and puts its stock back on sale. It can't be undone. It pays nothing back: if money did arrive, send it back by hand first.</Text>
              <div className="flex flex-wrap gap-2">
                <Button size="small" variant="danger" disabled={!reason.trim()} isLoading={busy} onClick={() => decide("reject")}>Reject and cancel the order</Button>
                <Button size="small" variant="secondary" onClick={() => setRefusing(false)}>Go back to checking</Button>
              </div>
            </fieldset>
          )}
          {error && <div role="alert"><Alert variant="error">{error}</Alert></div>}
        </div>
        <div>{row.has_proof ? <Screenshot id={row.id} /> : <Text size="small" className="text-ui-fg-subtle">No screenshot{row.status === "awaiting_payment" ? " yet" : ""}.</Text>}</div>
      </div>
    </Container>
  )
}

const MomoPage = () => {
  const [params, setParams] = useSearchParams()
  const pages = useQueryClient()
  const filter = params.get("show") ?? "submitted"
  const openId = params.get("payment")
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const { momo_payments } = await call<{ momo_payments: Row[] }>("/admin/momo")
      setRows(momo_payments)
      setError(null)
      return momo_payments
    } catch (e) { setError((e as Error).message); return null }
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t) }, [load])

  const go = (payment: string | null, replace = false) => setParams((now) => { const next = new URLSearchParams(now); if (payment) next.set("payment", payment); else next.delete("payment"); return next }, { replace })
  const waiting = toCheck(rows ?? [])
  const open = rows?.find((r) => r.id === openId)
  const shown = filter === "submitted" ? waiting : (rows ?? []).filter((r) => filter === "all" || r.status === filter)

  const decided = async (row: Row, words: string) => {
    // The order's own page would go on showing the old payment.
    pages.invalidateQueries({ queryKey: ["orders"] })
    const fresh = toCheck((await load()) ?? waiting).filter((r) => r.id !== row.id)
    setDone(`${words} ${fresh.length ? `Next: ${number(fresh[0]).toLowerCase()}.` : "Nothing more to check."}`)
    // In place of the finished one, so that Back leads to the list and not to it.
    go(fresh[0]?.id ?? null, true)
  }

  return (
    <div className="flex flex-col gap-3">
      {done && <div role="status"><Alert key={done} variant="success" dismissible>{done}</Alert></div>}
      {error && <div role="alert"><Alert variant="error">{error} <button type="button" className="underline" onClick={load}>Try again</button></Alert></div>}
      {open && <Check key={`${open.id} ${open.status}`} row={open} place={open.status === "submitted" ? `${waiting.indexOf(open) + 1} of ${waiting.length} to check` : ""} onDecided={decided} onBack={() => { setDone(null); go(null) }} />}
      {!open && (
        <Container className="divide-y p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div>
              <Heading level="h1">MoMo payments</Heading>
              <Text size="small" className="text-ui-fg-subtle">Look for each payment in the MoMo account's own statement, then confirm or reject it. The oldest comes first.</Text>
            </div>
            {waiting.length > 0 && <Button size="small" onClick={() => go(waiting[0].id)}>Start checking ({waiting.length})</Button>}
          </div>
          {openId && rows && <div className="px-6 py-4"><Text size="small">That payment is not among the newest 200. Look for its order under Orders.</Text></div>}
          <div className="flex flex-wrap gap-2 px-6 py-3" role="group" aria-label="Show">
            {FILTERS.map(([value, label]) => <Button key={value} size="small" variant="secondary" aria-pressed={filter === value} className={filter === value ? "font-semibold underline" : ""} onClick={() => setParams({ show: value })}>{label}</Button>)}
          </div>
          {!rows && !error && <div className="px-6 py-4"><Text size="small">Looking for payments…</Text></div>}
          {rows && shown.length === 0 && <div className="flex flex-col items-start gap-2 px-6 py-4"><Text>{filter === "submitted" ? "Nothing to check now. New payments show here by themselves." : "No payments here."}</Text><Text size="small"><Link className="text-ui-fg-interactive" to="/to-do">Return to To do</Link></Text></div>}
          <ul className="divide-y">
            {shown.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><Text weight="plus">{number(row)}: {total(row)}</Text><Badge size="2xsmall" color={STATUS[row.status]?.color ?? "grey"}>{STATUS[row.status]?.label ?? row.status}</Badge></div>
                  <Text size="small" className="break-all text-ui-fg-subtle">{[row.order?.email, row.transaction_id, row.submitted_at ? `sent ${when(row.submitted_at)}` : `time ends ${when(row.expires_at)}`].filter(Boolean).join(" · ")}</Text>
                  {!!row.same_id?.length && <Text size="small" className="text-ui-fg-error">{sameId(row)}</Text>}
                </div>
                <Button size="small" variant="secondary" aria-label={`${row.status === "submitted" ? "Check" : "Open"} ${number(row)}`} onClick={() => go(row.id)}>{row.status === "submitted" ? "Check" : "Open"}</Button>
              </li>
            ))}
          </ul>
        </Container>
      )}
    </div>
  )
}

export const config = defineRouteConfig({ label: "MoMo payments", icon: CreditCard, rank: 2 })
export default MomoPage
