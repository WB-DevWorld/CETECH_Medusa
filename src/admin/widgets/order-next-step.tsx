import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Badge, Button, Container, Heading, Text } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import type { NextStep } from "../../lib/order-steps"
import { call } from "../lib/call"

// Top of the order's page: where the order stands, and the one thing to do next (CM-059, src/lib/order-steps.ts).
// src/migration-scripts/guidance-first.ts puts it at the top, by its id.

const WORDS = { done: "done", now: "now", later: "to come" } as const

const OrderNextStep = ({ data }: { data: { id: string; updated_at?: string } }) => {
  const [next, setNext] = useState<NextStep | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let gone = false
    call<{ next_step: NextStep }>(`/admin/orders/${data.id}/next-step`)
      .then((r) => { if (!gone) { setNext(r.next_step); setError(null) } })
      .catch((e: Error) => { if (!gone) setError(e.message) })
    return () => { gone = true }
    // The page hands over the order again after each change on it.
  }, [data, tries])

  return (
    <Container className="flex flex-col gap-3 px-6 py-4">
      {error && <div className="flex items-center gap-3" role="alert"><Text size="small" className="text-ui-fg-error">{error}</Text><Button size="small" variant="secondary" onClick={() => setTries((n) => n + 1)}>Try again</Button></div>}
      {!error && !next && <Text size="small" className="text-ui-fg-subtle">Looking up the next step…</Text>}
      {next && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1" role="status">
              <Text size="small" className="text-ui-fg-subtle">{next.who === "you" ? "Your next step" : next.who === "erpnext" ? "Next step, in ERPNext" : next.who === "shopper" ? "Waiting for the customer" : "No next step"}</Text>
              <Heading level="h2">{next.title}</Heading>
              <Text size="small">{next.what}</Text>
            </div>
            {next.link && <Button size="small" asChild><Link to={next.link.to}>{next.link.label}</Link></Button>}
          </div>
          {next.steps.length > 0 && (
            <ol className="flex flex-wrap gap-2" aria-label="Steps of this order">
              {next.steps.map((s) => <li key={s.name} aria-current={s.state === "now" ? "step" : undefined}><Badge size="2xsmall" color={s.state === "done" ? "green" : s.state === "now" ? "blue" : "grey"}>{s.name}: {WORDS[s.state]}</Badge></li>)}
            </ol>
          )}
        </>
      )}
    </Container>
  )
}

export const config = defineWidgetConfig({ id: "cetech-order-next-step", zone: "order.details" })
export default OrderNextStep
