import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Clock } from "@medusajs/icons"
import { Alert, Button, Container, Heading, Input, Table, Text } from "@medusajs/ui"
import { useEffect, useState } from "react"

// Settings, Staff changes (CM-049): who changed what in the admin, newest first. Reading only.

declare const __BACKEND_URL__: string | undefined

type Row = { id: string; at: string; who: string; method: string; route: string; object_id: string | null }
type Answer = { staff_changes: Row[]; count: number; offset: number; limit: number }

const base = (typeof __BACKEND_URL__ === "string" && __BACKEND_URL__ !== "/" ? __BACKEND_URL__ : "").replace(/\/+$/, "")

async function read(offset: number, object: string): Promise<Answer> {
  const headers: Record<string, string> = { accept: "application/json" }
  const jwt = typeof localStorage !== "undefined" ? localStorage.getItem("medusa_auth_token") : null
  if (jwt) headers.authorization = `Bearer ${jwt}`
  const res = await fetch(`${base}/admin/staff-changes?${new URLSearchParams({ offset: String(offset), object_id: object })}`, { headers, credentials: "include" })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.message || `HTTP ${res.status}`)
  return data as Answer
}

const StaffChangesPage = () => {
  const [offset, setOffset] = useState(0)
  const [object, setObject] = useState("")
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      read(offset, object)
        .then((a) => { if (current) { setAnswer(a); setError(null) } })
        .catch((e: Error) => { if (current) setError(e.message) })
    }, 300)
    return () => { current = false; clearTimeout(timer) }
  }, [offset, object])

  return (
    <Container className="flex flex-col gap-y-4">
      <div>
        <Heading level="h1">Staff changes</Heading>
        <Text className="text-ui-fg-subtle">
          Every change made in this admin in the last 180 days: who, when and on which item. What was typed is not kept.
          The Commerce Bridge's own changes are not listed.
        </Text>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <Input aria-label="Find an item by its ID" placeholder="Find an item by its ID, for example order_..." value={object}
        onChange={(e) => { setObject(e.target.value); setOffset(0) }} />
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell>When</Table.HeaderCell>
            <Table.HeaderCell>Who</Table.HeaderCell>
            <Table.HeaderCell>Change</Table.HeaderCell>
            <Table.HeaderCell>Item</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {(answer?.staff_changes ?? []).map((row) => (
            <Table.Row key={row.id}>
              <Table.Cell>{new Date(row.at).toLocaleString()}</Table.Cell>
              <Table.Cell>{row.who}</Table.Cell>
              <Table.Cell>{row.method} {row.route.replace(/^\/admin\//, "")}</Table.Cell>
              <Table.Cell>{row.object_id ?? ""}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
      {answer && !answer.count && <Text>No changes found.</Text>}
      {answer && answer.count > 0 && (
        <div className="flex items-center justify-between">
          <Text>{offset + 1} to {offset + answer.staff_changes.length} of {answer.count}</Text>
          <div className="flex gap-x-2">
            <Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - answer.limit))}>Newer</Button>
            <Button variant="secondary" disabled={offset + answer.limit >= answer.count} onClick={() => setOffset(offset + answer.limit)}>Older</Button>
          </div>
        </div>
      )}
    </Container>
  )
}

export const config = defineRouteConfig({ label: "Staff changes", icon: Clock })

export default StaffChangesPage
