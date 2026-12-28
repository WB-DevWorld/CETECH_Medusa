import { defineRouteConfig } from "@medusajs/admin-sdk"
import { CheckCircle } from "@medusajs/icons"
import { Alert, Button, Container, Heading, Text } from "@medusajs/ui"
import { useCallback, useEffect, useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import type { OrderStep } from "../../../lib/order-steps-query"
import { call, money, when } from "../../lib/call"
import { count, type ToDo } from "../../lib/to-do"

// To do (CM-059): everything that waits for a person in Medusa Admin, oldest first. One press opens the
// exact order, payment or product. Work that ERPNext has now is named below it, without a button.

const Row = ({ title, detail, link }: { title: string; detail: ReactNode; link?: { to: string; label: string; about: string } }) => (
  <li className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
    <div className="min-w-0"><Text weight="plus">{title}</Text><Text size="small" className="text-ui-fg-subtle">{detail}</Text></div>
    {link && <Button size="small" variant="secondary" asChild><Link to={link.to} aria-label={`${link.label}: ${link.about}`}>{link.label}</Link></Button>}
  </li>
)
const Section = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => (
  <Container className="divide-y p-0"><div className="px-6 py-4"><Heading level="h2">{title}</Heading><Text size="small" className="text-ui-fg-subtle">{note}</Text></div><ul className="divide-y">{children}</ul></Container>
)
const about = ({ order }: OrderStep) => `Order #${order.display_id}`
const facts = ({ order }: OrderStep) => `${money(order.total, order.currency_code)} · ${order.email ?? "no email"} · ${when(order.created_at)}`

const ToDoPage = () => {
  const [todo, setTodo] = useState<ToDo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    try { setTodo(await call<ToDo>("/admin/to-do")); setError(null) } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t) }, [load])

  return (
    <div className="flex flex-col gap-3">
      <Container className="px-6 py-4">
        <Heading level="h1">To do</Heading>
        <Text size="small" className="text-ui-fg-subtle" role="status">{!todo ? "Looking for what waits…" : count(todo) === 0 ? "Nothing waits for you now. New work shows here by itself." : "Start at the top: the oldest comes first."}</Text>
        {error && <div className="mt-3"><Alert variant="error">{error} <button type="button" className="underline" onClick={load}>Try again</button></Alert></div>}
      </Container>
      {!!todo?.orders.length && (
        <Section title="Orders" note="Each needs one thing from you.">
          {todo.orders.map((o) => <Row key={o.order.id} title={`${about(o)}: ${o.next.title}`} detail={facts(o)} link={{ ...(o.next.link ?? { to: `/orders/${o.order.id}`, label: "Open the order" }), about: about(o) }} />)}
        </Section>
      )}
      {!!todo?.ready_to_publish.length && (
        <Section title="Products to look through and publish" note="They have arrived from the PIM. Shoppers can't see them until a person publishes them.">
          {todo.ready_to_publish.map((p) => <Row key={p.product_id} title={p.title} detail={`For ${p.shops.map((s) => s.name).join(", ")}${p.pictures ? "" : ". No picture yet"}`} link={{ to: `/products/${p.product_id}`, label: "Look it through", about: p.title }} />)}
        </Section>
      )}
      {!!todo?.with_erpnext.length && (
        <Section title="With ERPNext now" note="Paid. They are packed in ERPNext, which then tells Medusa. Nothing to do here.">
          {todo.with_erpnext.map((o) => <Row key={o.order.id} title={`${about(o)}: ${o.next.title}`} detail={facts(o)} />)}
        </Section>
      )}
      {!!todo?.not_ready.length && (
        <Section title="Products that can't be published yet" note="Put right in ERPNext or the PIM. They move up by themselves.">
          {todo.not_ready.map((p) => <Row key={p.product_id} title={p.title} detail={[...new Set(p.shops.flatMap((s) => s.reasons.map((r) => r.message)))].join(" ")} />)}
        </Section>
      )}
      {(todo?.more_orders || todo?.more_drafts) && <Container className="px-6 py-4"><Text size="small">There is more than this page shows. Older {[todo.more_orders && "orders", todo.more_drafts && "drafts"].filter(Boolean).join(" and ")} are under Orders and Products.</Text></Container>}
    </div>
  )
}

export const config = defineRouteConfig({ label: "To do", icon: CheckCircle, rank: 1 })
export default ToDoPage
