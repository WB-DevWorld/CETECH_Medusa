// What one shop took in a day, for that shop's own dashboard (CM-054, request M12): orders placed, paid
// and cancelled, and the money paid and paid back. Each thing counts on its own day (UTC): an order placed
// on Monday, paid on Tuesday and refunded on Friday is in all three days, so a day never changes later
// because of something that happened after it.
//
// Test and live money never share a line. A Paystack payment says which it is; Mobile Money by hand can't
// say, so it has a line of its own. Amounts of different currencies are never added up. Nothing here
// tells who bought.
//
// This file needs no Medusa, so the tests can run it directly.

/** The most days one question may cover: a quarter of a year. */
export const MOST_DAYS = 92
const DAY_MS = 86_400_000

const dayOf = (value: unknown): number | null => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const at = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(at) && new Date(at).toISOString().startsWith(value) ? at : null
}
const written = (at: number) => new Date(at).toISOString().slice(0, 10)

/** The days a question is about, both ends included: `from` alone is one day, nothing at all is today. Null when it can't be answered. */
export function daysAsked(from: unknown, to: unknown, now = Date.now()): string[] | null {
  const first = from === undefined && to === undefined ? dayOf(written(now)) : dayOf(from)
  const last = to === undefined ? first : dayOf(to)
  if (first === null || last === null || last < first || (last - first) / DAY_MS >= MOST_DAYS) return null
  return Array.from({ length: (last - first) / DAY_MS + 1 }, (_, i) => written(first + i * DAY_MS))
}

/** The moments that bound those days: from the first one's midnight up to, not including, the midnight after the last. */
export const boundsOf = (days: string[]): [string, string] => [`${days[0]}T00:00:00Z`, new Date(Date.parse(`${days.at(-1)}T00:00:00Z`) + DAY_MS).toISOString()]

/**
 * One row for each day, way of paying, thing that happened and currency.
 * - An order is under the way it was first paid, or meant to be, so that its placed, paid and cancelled
 *   are on the same line. It is paid once all of a payment is in; a part of it counts as money only.
 * - Money is what was really taken and given back, part by part, whatever became of the order.
 *   A refund that failed is deleted by Medusa. One that Medusa made before it kept a refund's status
 *   says "pending" for good, so the status is not looked at.
 * - Test or live is Paystack's own word, or else the key the payment started with (paymentMode in
 *   ../modules/matlao-paystack/checks.ts), read from the session: a refund writes over the payment's data.
 * - Only orders to which something happened in the days asked for are read, and each list is gone through
 *   once: this runs on the database that serves checkout.
 * - payment_collection.completed_at is no use for the day: Medusa sets it anew at each refund.
 */
export const TOTALS_SQL = `
  with sold as (
    select id, created_at, canceled_at from "order"
     where sales_channel_id = any(cast(:channels as text[])) and deleted_at is null and is_draft_order = false
       and (created_at >= cast(:start as timestamptz) and created_at < cast(:end as timestamptz)
         or canceled_at >= cast(:start as timestamptz) and canceled_at < cast(:end as timestamptz)
         or id in (select link.order_id from order_payment_collection link join payment p on p.payment_collection_id = link.payment_collection_id
                    where p.captured_at >= cast(:start as timestamptz) and p.captured_at < cast(:end as timestamptz)
                       or p.id in (select payment_id from capture where created_at >= cast(:start as timestamptz) and created_at < cast(:end as timestamptz)
                                   union all select payment_id from refund where created_at >= cast(:start as timestamptz) and created_at < cast(:end as timestamptz))))
  ), pay as (
    select p.id, sold.id as order_id, p.created_at, p.captured_at, upper(p.currency_code) as currency,
           case p.provider_id when :paystack then 'paystack' when :momo then 'momo' else 'other' end as payment,
           case when p.provider_id = :paystack
                 and coalesce(s.data->'paystackTxData'->>'domain', s.data->>'matlaoMode') in ('test', 'live')
                then coalesce(s.data->'paystackTxData'->>'domain', s.data->>'matlaoMode') else 'not_marked' end as mode
      from sold
      join order_payment_collection link on link.order_id = sold.id and link.deleted_at is null
      join payment p on p.payment_collection_id = link.payment_collection_id and p.deleted_at is null
      left join payment_session s on s.id = p.payment_session_id
  ), counted as (
    select sold.*, coalesce(f.payment, 'other') as payment, coalesce(f.mode, 'not_marked') as mode, f.paid_at
      from sold
      left join (select distinct on (order_id) order_id, payment, mode, min(captured_at) over (partition by order_id) as paid_at
                   from pay order by order_id, created_at, id) f on f.order_id = sold.id
  ), happened as (
    select created_at as at, payment, mode, 'placed' as what, cast(null as text) as currency, cast(1 as numeric) as amount from counted
    union all select paid_at, payment, mode, 'paid', null, 1 from counted
    union all select canceled_at, payment, mode, 'cancelled', null, 1 from counted
    union all select c.created_at, payment, mode, 'money_paid', currency, c.amount from pay join capture c on c.payment_id = pay.id and c.deleted_at is null
    union all select r.created_at, payment, mode, 'money_refunded', currency, r.amount from pay join refund r on r.payment_id = pay.id and r.deleted_at is null
  )
  select to_char(at at time zone 'UTC', 'YYYY-MM-DD') as day, payment, mode, what, currency, cast(sum(amount) as text) as amount
    from happened
   where at >= cast(:start as timestamptz) and at < cast(:end as timestamptz)
   group by 1, 2, 3, 4, 5
   order by 1, 2, 3, 4, 5`

export type TotalsRow = { day: string; payment: string; mode: string; what: "placed" | "paid" | "cancelled" | "money_paid" | "money_refunded"; currency: string | null; amount: string }
export type Line = {
  payment: string
  mode: string
  orders: { placed: number; paid: number; cancelled: number }
  money: { currency: string; paid: number; refunded: number }[]
}

/** Every day asked for, also one on which nothing happened: that one has no lines. */
export function totalsAnswer(days: string[], rows: TotalsRow[]): { day: string; lines: Line[] }[] {
  return days.map((day) => {
    const lines: Line[] = []
    for (const row of rows.filter((r) => r.day === day)) {
      let line = lines.find((l) => l.payment === row.payment && l.mode === row.mode)
      if (!line) lines.push((line = { payment: row.payment, mode: row.mode, orders: { placed: 0, paid: 0, cancelled: 0 }, money: [] }))
      if (row.what === "money_paid" || row.what === "money_refunded") {
        let money = line.money.find((m) => m.currency === row.currency)
        if (!money) line.money.push((money = { currency: row.currency!, paid: 0, refunded: 0 }))
        money[row.what === "money_paid" ? "paid" : "refunded"] = Number(row.amount)
      } else line.orders[row.what] = Number(row.amount)
    }
    return { day, lines }
  })
}
