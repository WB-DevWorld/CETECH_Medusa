import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { refreshCartItemsWorkflow } from "@medusajs/medusa/core-flows"
import { ADDRESS_FIELDS, AddressError, DOLLARS_OUTSIDE_GHANA, dollarsInGhana, parseAddress } from "../../../../../lib/delivery-address"
import { dollarRegion } from "../../../../../lib/dollar-region"

// POST /store/carts/:id/delivery-address {country_code, first_name, ...}: the basket's delivery address
// in any country, except Ghana for a dollar basket (CM-037). Medusa's own POST /store/carts/:id refuses a
// country outside the basket's region, and a country can be in one region only. Prices, tax, delivery
// choices and the payment amount are worked out again. Off (404) while the store has no dollar region.
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  if (!(await dollarRegion(req.scope))) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Delivery to any country is not switched on in this store.")
  let address
  try {
    address = parseAddress(req.body)
  } catch (e) {
    if (e instanceof AddressError) throw new MedusaError(MedusaError.Types.INVALID_DATA, e.message)
    throw e
  }
  const id = req.params.id
  const carts = req.scope.resolve(Modules.CART)
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const [country] = await req.scope.resolve(Modules.REGION).listCountries({ iso_2: [address.country_code] })
  if (!country) throw new MedusaError(MedusaError.Types.INVALID_DATA, `There is no country with the code ${address.country_code}.`)

  await req.scope.resolve(Modules.LOCKING).execute(`${id}:delivery-address`, async () => {
    const { data: [cart] } = await query.graph({ entity: "cart", fields: ["id", "completed_at", "currency_code", "shipping_address.*"], filters: { id } })
    if (!cart) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Cart ${id} was not found`)
    if (cart.completed_at) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This basket is already an order. Its address can't be changed here.")
    if (dollarsInGhana(cart.currency_code, address.country_code)) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, DOLLARS_OUTSIDE_GHANA)
    const held = cart.shipping_address as Record<string, any> | null
    await carts.updateCarts(id, { shipping_address: address } as never)
    try {
      await refreshCartItemsWorkflow(req.scope).run({ input: { cart_id: id, force_refresh: true } })
    } catch (e) {
      // The basket keeps the address its tax and delivery were worked out for.
      const before = held && Object.fromEntries([...ADDRESS_FIELDS, "country_code", "metadata"].map((k) => [k, held[k] ?? null]))
      await carts.updateCarts(id, { shipping_address: before } as never)
      throw e
    }
  }, { timeout: 5 })

  const { data: [cart] } = await query.graph({
    entity: "cart",
    fields: ["id", "currency_code", "region_id", "total", "item_total", "shipping_total", "tax_total", "shipping_address.*", "shipping_methods.id", "shipping_methods.name", "shipping_methods.amount", "shipping_methods.shipping_option_id"],
    filters: { id },
  })
  res.json({ cart })
}
