import { defineRouteConfig } from "@medusajs/admin-sdk"
import { CalendarMini } from "@medusajs/icons"
import { Alert, Badge, Button, Container, Heading, Input, Label, Select, Table, Text } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"

// Settings, Delivery holidays (CM-048): staff keep each selling company's public holidays and say for
// each one whether it delivers that day. The shops and ERPNext follow it (src/lib/delivery-holidays.ts).

declare const __BACKEND_URL__: string | undefined
const base = (typeof __BACKEND_URL__ === "string" && __BACKEND_URL__ !== "/" ? __BACKEND_URL__ : "").replace(/\/+$/, "")

type Holiday = { date: string; name: string; deliveries: boolean | null }
type Day = { date: string; name: string }
type Times = { order_by: string; free_before?: string }
type ErpNext = { as_of: string; channels: Record<string, { closed: Day[]; open: Day[]; closed_weekdays: string[]; same_day: Times; next_day: Times }> }
type Company = { company: string; name: string; holidays: Holiday[]; erpnext: ErpNext | null }
type Form = { was?: string; date: string; name: string; deliveries: "" | "yes" | "no" }

const EMPTY: Form = { date: "", name: "", deliveries: "" }

async function call(method: "GET" | "POST" | "DELETE", query = "", body?: unknown): Promise<Company[]> {
  const headers: Record<string, string> = { accept: "application/json" }
  const jwt = typeof localStorage !== "undefined" ? localStorage.getItem("medusa_auth_token") : null
  if (jwt) headers.authorization = `Bearer ${jwt}`
  if (body) headers["content-type"] = "application/json"
  const res = await fetch(`${base}/admin/delivery-holidays${query}`, { method, headers, credentials: "include", body: body ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.message || `HTTP ${res.status}`)
  return data.companies
}

const shown = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
const today = () => new Date().toISOString().slice(0, 10)

/** What ERPNext says for the company (CM-064). It has the final say, so staff must see it beside their own list. */
const FromErpNext = ({ settings }: { settings: ErpNext }) => {
  const all = settings.channels["*"]
  const days = (list: Day[]) => list.filter((d) => d.date >= today()).map((d) => `${shown(d.date)}${d.name ? ` (${d.name})` : ""}`).join("; ") || "none"
  const others = Object.keys(settings.channels).length - 1
  return (
    <div className="flex flex-col gap-1 px-6 py-4">
      <Text size="small" weight="plus">ERPNext decides this company's delivery days and hours</Text>
      <Text size="small" className="text-ui-fg-subtle">
        Same-day: paid before {all.same_day.order_by}{all.same_day.free_before ? `, or ${all.same_day.free_before} when free` : ""}. Next-day: paid by {all.next_day.order_by}. No delivery on: {all.closed_weekdays.map((d) => d[0].toUpperCase() + d.slice(1)).join(", ") || "no day of the week"}.
      </Text>
      <Text size="small" className="text-ui-fg-subtle">Closed: {days(all.closed)}.</Text>
      <Text size="small" className="text-ui-fg-subtle">Kept open: {days(all.open)}.</Text>
      <Text size="small" className="text-ui-fg-subtle">
        The list below can only close more days. To deliver on a day ERPNext closes, ask an ERPNext administrator to mark it Open.{others > 0 ? " A shop can have days and hours of its own in ERPNext." : ""} Received for {new Date(settings.as_of).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.
      </Text>
    </div>
  )
}

const CompanyHolidays = ({ company, onChange }: { company: Company; onChange: (all: Company[]) => void }) => {
  const [form, setForm] = useState<Form>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const id = (field: string) => `${company.company}-${field}`

  const run = async (work: () => Promise<Company[]>) => {
    setBusy(true)
    try {
      onChange(await work())
      setForm(EMPTY)
      setError(null)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const save = () => run(() => call("POST", "", {
    company: company.company, was: form.was, date: form.date, name: form.name,
    deliveries: form.deliveries === "" ? null : form.deliveries === "yes",
  }))
  const remove = (h: Holiday) => {
    if (!window.confirm(`Remove ${h.name}, ${shown(h.date)}? New orders can then be promised for that day.`)) return
    void run(() => call("DELETE", `?company=${encodeURIComponent(company.company)}&date=${h.date}`))
  }
  const all = company.erpnext?.channels["*"]
  /** Where ERPNext decided otherwise than the list. */
  const says = (h: Holiday) =>
    all?.open.some((d) => d.date === h.date) ? (h.deliveries !== true && "ERPNext delivers") : h.deliveries === true && all?.closed.some((d) => d.date === h.date) && "Closed by ERPNext"
  const open = company.holidays.filter((h) => h.deliveries === null && h.date >= today()).length

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{company.name}</Heading>
        {open > 0 && <Text size="small" className="text-ui-fg-subtle">{open === 1 ? "One holiday still needs" : `${open} holidays still need`} your choice. Until then it counts as no deliveries.</Text>}
      </div>
      {company.erpnext && <FromErpNext settings={company.erpnext} />}
      {company.holidays.length === 0 ? (
        <Text size="small" className="text-ui-fg-subtle px-6 py-4">No holidays yet.</Text>
      ) : (
        <div className="overflow-x-auto"><Table>
          <Table.Header><Table.Row><Table.HeaderCell>Day</Table.HeaderCell><Table.HeaderCell>Holiday</Table.HeaderCell><Table.HeaderCell>Deliveries</Table.HeaderCell><Table.HeaderCell /></Table.Row></Table.Header>
          <Table.Body>
            {company.holidays.map((h) => (
              <Table.Row key={h.date} className={h.date < today() ? "text-ui-fg-muted" : undefined}>
                <Table.Cell>{shown(h.date)}</Table.Cell>
                <Table.Cell>{h.name}</Table.Cell>
                <Table.Cell>
                  <Badge size="2xsmall" color={h.deliveries === null ? "orange" : h.deliveries ? "green" : "grey"}>{h.deliveries === null ? "Not chosen: counts as no" : h.deliveries ? "Yes" : "No"}</Badge>
                  {says(h) && <Badge size="2xsmall" color="orange" className="ml-2">{says(h)}</Badge>}
                </Table.Cell>
                <Table.Cell className="text-right">
                  <Button size="small" variant="transparent" disabled={busy} aria-label={`Change ${h.name}`} onClick={() => { setError(null); setForm({ was: h.date, date: h.date, name: h.name, deliveries: h.deliveries === null ? "" : h.deliveries ? "yes" : "no" }) }}>Change</Button>
                  <Button size="small" variant="transparent" disabled={busy} aria-label={`Remove ${h.name}`} onClick={() => remove(h)}>Remove</Button>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table></div>
      )}
      <form className="flex flex-wrap items-end gap-3 px-6 py-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <div className="flex flex-col gap-1"><Label size="small" htmlFor={id("date")}>Day</Label><Input id={id("date")} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
        <div className="flex flex-col gap-1"><Label size="small" htmlFor={id("name")}>Holiday</Label><Input id={id("name")} maxLength={80} placeholder="New Year's Day" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div className="flex w-40 flex-col gap-1">
          <Label size="small" htmlFor={id("deliveries")}>Deliveries that day?</Label>
          <Select value={form.deliveries} onValueChange={(v) => setForm({ ...form, deliveries: v as Form["deliveries"] })}>
            <Select.Trigger id={id("deliveries")}><Select.Value placeholder="Choose" /></Select.Trigger>
            <Select.Content><Select.Item value="no">No</Select.Item><Select.Item value="yes">Yes</Select.Item></Select.Content>
          </Select>
        </div>
        <Button type="submit" size="small" isLoading={busy}>{form.was ? "Save the change" : "Add holiday"}</Button>
        {form.was && <Button type="button" size="small" variant="secondary" disabled={busy} onClick={() => { setForm(EMPTY); setError(null) }}>Cancel</Button>}
        {error && <Alert variant="error" className="w-full">{error}</Alert>}
      </form>
    </Container>
  )
}

const DeliveryHolidaysPage = () => {
  const [companies, setCompanies] = useState<Company[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => { call("GET").then((all) => { setCompanies(all); setError(null) }, (e) => setError((e as Error).message)) }, [])
  useEffect(() => { load() }, [load])

  return (
    <div className="flex flex-col gap-3">
      <Container className="px-6 py-4">
        <Heading level="h1">Delivery holidays</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Add each public holiday and say whether you deliver that day. On a "No" day the shops promise no delivery, and orders go on the next delivery day. There are no deliveries on a Sunday, unless ERPNext opens one. A change counts for new orders only. Add a holiday again for each year.
        </Text>
      </Container>
      {error && <Alert variant="error">{error} <Button size="small" variant="transparent" onClick={load}>Try again</Button></Alert>}
      {!companies && !error && <Text size="small" className="px-6">Loading…</Text>}
      {companies?.map((c) => <CompanyHolidays key={c.company} company={c} onChange={setCompanies} />)}
    </div>
  )
}

export const config = defineRouteConfig({ label: "Delivery holidays", icon: CalendarMini })
export default DeliveryHolidaysPage
