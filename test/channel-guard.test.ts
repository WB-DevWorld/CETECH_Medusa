import { test } from "node:test"
import assert from "node:assert/strict"
import { variantsOutsideChannel } from "../src/lib/channel-guard.ts"

test("a variant is refused unless its product is in the cart's channel (CM-026)", () => {
  const variants = [
    { id: "variant_in", product: { sales_channels: [{ id: "sc_matlao" }, { id: "sc_next" }] } },
    { id: "variant_other", product: { sales_channels: [{ id: "sc_next" }] } },
    { id: "variant_none", product: { sales_channels: [] } },
    { id: "variant_null", product: null },
  ]
  assert.deepEqual(variantsOutsideChannel(variants, "sc_matlao"), ["variant_other", "variant_none", "variant_null"])
  assert.deepEqual(variantsOutsideChannel([], "sc_matlao"), [])
})
