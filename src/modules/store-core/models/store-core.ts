import { model } from "@medusajs/framework/utils"

// The newest `core` seen on a sales channel (CM-071, src/lib/store-core.ts). `id` is the channel's. Written
// only there, in one step. `version` is a whole number too long for an integer column. A row is never deleted, or an older `core` would count again.
const StoreCore = model.define("store_core", { id: model.text().primaryKey(), version: model.text() })

export default StoreCore
