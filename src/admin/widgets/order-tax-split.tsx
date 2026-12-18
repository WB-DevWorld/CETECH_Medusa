import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Container, Heading, Text } from "@medusajs/ui"
import { useEffect, useState } from "react"

// Order page: the Ghana tax split GRA expects (VAT 15%, NHIL 2.5%, GETFund 2.5%, each on the
// net), rounded to the pesewa so the lines add up to the order total. src/lib/ghana-tax.ts.

declare const __BACKEND_URL__: string | undefined
const base = (typeof __BACKEND_URL__ === "string" && __BACKEND_URL__ !== "/" ? __BACKEND_URL__ : "").replace(/\/+$/, "")

type Split = { currency_code: string; total: number; net: number; tax_total: number; taxes: { code: string; name: string; rate: number; amount: number }[] }

const money = (n: number, c: string) => `${c.toUpperCase()} ${n.toFixed(2)}`

const OrderTaxSplit = ({ data }: { data: { id: string } }) => {
  const [split, setSplit] = useState<Split | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const headers: Record<string, string> = { accept: "application/json" }
    const jwt = typeof localStorage !== "undefined" ? localStorage.getItem("medusa_auth_token") : null
    if (jwt) headers.authorization = `Bearer ${jwt}`
    fetch(`${base}/admin/orders/${data.id}/tax-split`, { headers, credentials: "include" })
      .then(async (r) => { const body = await r.json(); if (!r.ok) throw new Error(body?.message || `HTTP ${r.status}`); setSplit(body.tax_split) })
      .catch((e) => setError(String(e.message ?? e)))
  }, [data.id])

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4"><Heading level="h2">Ghana tax</Heading></div>
      <div className="px-6 py-4 flex flex-col gap-1">
        {error && <Text size="small" className="text-ui-fg-error">{error}</Text>}
        {split && (
          <>
            <Row label="Net (before tax)" value={money(split.net, split.currency_code)} />
            {split.taxes.length === 0 && <Text size="small" className="text-ui-fg-subtle">No tax on this order (tax switched off for the company).</Text>}
            {split.taxes.map((t) => <Row key={t.code} label={`${t.name} ${t.rate}%`} value={money(t.amount, split.currency_code)} />)}
            <Row label="Total paid" value={money(split.total, split.currency_code)} strong />
          </>
        )}
      </div>
    </Container>
  )
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className="flex justify-between">
    <Text size="small" weight={strong ? "plus" : "regular"}>{label}</Text>
    <Text size="small" weight={strong ? "plus" : "regular"}>{value}</Text>
  </div>
)

export const config = defineWidgetConfig({ zone: "order.details.side.after" })
export default OrderTaxSplit
