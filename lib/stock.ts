import type { Tx } from './db'
export async function inventoryReady(t: Tx) {
  return Boolean((await t`select to_regclass('uc.stock_moves') ready`)[0].ready)
}
