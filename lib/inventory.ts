import { check, transaction, catalogSnapshot, type Input, type Tx } from './db'
import { financialOwner } from './finance'
import { inventoryReady } from './stock'
export type Product = {
  id: string
  name: string
  price: number
  supply: boolean
  tracked: boolean
  quantity: number
  unit: string
  worth: string
  revision: number
}
export type InventoryData = Awaited<ReturnType<typeof inventory>>
export async function inventory(uid: string | null, b: Input) {
  const run = async (t: Tx) => {
    const shop = await financialOwner(t, uid)
    check(uid)
    check(await inventoryReady(t), 'Apply the inventory migration to use this screen.', 409)
    if (b.command !== undefined) check(false, 'Unknown inventory action.', 422)
    const items = await t<
      Product[]
    >`select id,name,price,supply,tracked,quantity,unit,worth,revision from products where active order by lower(name)`
    return { items, currency: shop.currency, zone: shop.zone }
  }
  return b.command === undefined ? catalogSnapshot(run) : transaction(run)
}
