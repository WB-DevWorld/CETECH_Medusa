// Pure helper: what the buyer was told about the state of the goods and the warranty, kept on the order
// line. The product can change or go later, the order can't. No Medusa imports, so tests run it directly.

type Metadata = Record<string, unknown> | null | undefined
export type Fact = { code: string; name?: string; value: unknown; unit?: string | null }

export const SOLD_AS = "cetech_sold_as"
/** The PIM's codes (cetech_pim, data/product_kinds/details.json) for a promise that a dispute would turn on. */
const PROMISES = ["condition", "condition_grade", "known_faults", "warranty", "warranty_by", "warranty_covers"]

const facts = (metadata: Metadata) => (Array.isArray(metadata?.cetech_specifications) ? (metadata.cetech_specifications as (Fact | null)[]) : []).filter((f): f is Fact => !!f?.code)

/** `cetech_returns`: may the goods be sent back when nothing is wrong with them? Missing means nobody looked. */
const RETURNS = ["yes", "no", "only_unopened"]

/** The version's own facts win over the product's; a version's `value: null` means "doesn't apply" (P3). */
export function soldAs(product: Metadata, variant: Metadata): Fact[] {
  const own = new Map(facts(variant).map((f) => [f.code, f]))
  const general = new Map(facts(product).map((f) => [f.code, f]))
  const kept = PROMISES.flatMap((code) => {
    const fact = own.get(code) ?? general.get(code)
    return fact && fact.value !== null && fact.value !== undefined && fact.value !== "" ? [fact] : []
  })
  // Who gives a warranty and what it covers say nothing where this version has none.
  const promises = kept.some((f) => f.code === "warranty") ? kept : kept.filter((f) => !f.code.startsWith("warranty"))
  const returns = variant?.cetech_returns ?? product?.cetech_returns
  return RETURNS.includes(returns as string) ? [...promises, { code: "returns", value: returns }] : promises
}

/** The order line's new metadata, or null when nothing changes. A shopper can write a line's metadata, so whatever stood under our name is replaced. */
export function lineWithPromises(line: Metadata, promises: Fact[]): Record<string, unknown> | null {
  if (!promises.length && !(SOLD_AS in (line ?? {}))) return null
  const { [SOLD_AS]: _claimed, ...rest } = line ?? {}
  return promises.length ? { ...rest, [SOLD_AS]: promises } : rest
}
