import { stockOutlook } from './supply-forecast'
import { dayOf } from './model'
import { z } from 'zod'
import { audit } from './db'
import sharp from 'sharp'
import { check, transaction, catalogSnapshot, type Input, type Tx } from './db'
import { financialOwner } from './finance'
import { inventoryReady, move } from './stock'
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
  description: string
  category: string
  threshold: number
  barcode: string | null
  hasphoto: boolean
}
const name = z.string().trim().min(1).max(80)
const cents = z.number().int().min(0).max(1000000000)
const adjustment = z.object({
  id: z.uuid(),
  qty: z.number().int().positive().max(10000000),
  revision: z.number().int().min(0),
  note: z.string().trim().max(180).default(''),
})
const itemSchema = z.object({
  id: z.uuid().optional(),
  revision: z.number().int().optional(),
  name,
  price: cents,
  unit: z.enum(['pcs', 'ml', 'g']).default('pcs'),
  supply: z.boolean().default(false),
  tracked: z.boolean().default(true),
  description: z.string().trim().max(400).default(''),
  barcode: z.string().trim().max(80).nullish(),
  threshold: z.number().int().min(0).max(1000000000).default(0),
  category: z.string().trim().max(50).default(''),
  photo: z.string().max(200000).optional(),
})
async function thumbnail(value: string) {
  if (!value) return ''
  check(value.startsWith('data:image/jpeg;base64,/9j/'), 'Choose a valid product photo.', 422)
  const raw = Buffer.from(value.split(',')[1] ?? '', 'base64')
  check(raw.length >= 4, 'Choose a valid product photo.', 422)
  const out = await sharp(raw, { limitInputPixels: 2000000 })
    .rotate()
    .resize(240, 240, { fit: 'inside' })
    .webp({ quality: 80 })
    .toBuffer()
    .catch(() => null)
  check(out, 'Use a smaller product photo.', 422)
  return 'data:image/webp;base64,' + out.toString('base64')
}
async function saveItem(t: Tx, uid: string, b: Input) {
  const v = itemSchema.parse(b)
  check(
    v.supply ? v.price === 0 && v.tracked : v.price > 0 && v.unit === 'pcs',
    'Check the item type and selling price.',
    422,
  )
  const photo = v.photo === undefined ? null : await thumbnail(v.photo)
  const [saved] = v.id
    ? await t`update products set barcode=${v.barcode || null},threshold=${v.threshold},category=${v.category},name=${v.name},price=${v.price},description=${v.description},tracked=${v.tracked},photo=coalesce(${photo},photo),revision=revision+1
where id=${v.id} and active and revision=${v.revision ?? -1} and supply=${v.supply} and unit=${v.unit} and (not tracked or ${v.tracked}) returning id`
    : await t`insert into products(barcode,threshold,category,name,price,supply,tracked,unit,description,photo) values(${v.barcode || null},${v.threshold},${v.category},${v.name},${v.price},${v.supply},${v.tracked},${v.unit},${v.description},${photo ?? ''}) returning id`
  check(saved, 'Item changed. Refresh stock before editing.', 409)
  await audit(t, uid, 'Inventory item saved', null, saved.id)
}
const supplierSchema = z.object({
  name,
  contact: z.string().trim().min(1).max(160),
  notes: z.string().trim().max(400).default(''),
  id: z.uuid().optional(),
  revision: z.number().int().optional(),
})
export type Supplier = Required<z.infer<typeof supplierSchema>>
const orderLine = z.object({ id: z.uuid(), qty: z.number().int().min(1).max(10000000), total: cents })
type Order = {
  id: string
  status: string
  created: string
  name: string
  lines: (z.infer<typeof orderLine> & { name: string; unit: string })[]
}
export type InventoryData = Awaited<ReturnType<typeof inventory>>
export async function inventory(uid: string | null, b: Input) {
  const run = async (t: Tx) => {
    const shop = await financialOwner(t, uid)
    check(uid)
    check(await inventoryReady(t), 'Apply the inventory migration to use this screen.', 409)
    if (b.command === 'item')
      await saveItem(t, uid, b).catch((e) => {
        check(e.code !== '23505', 'Product name or barcode already in use.', 409)
        throw e
      })
    else if (b.command === 'receive') {
      const v = adjustment.extend({ total: cents }).parse(b)
      await move(t, uid, v.id, {
        kind: 'received',
        delta: v.qty,
        cost: v.total,
        note: v.note,
        revision: v.revision,
      })
    } else if (b.command === 'supplier') {
      const v = supplierSchema.parse(b)
      check(
        !(
          await t`select 1 from suppliers where lower(name)=lower(${v.name}) and id is distinct from ${v.id ?? null}::uuid`
        ).length,
        'Supplier already exists.',
        409,
      )
      const [saved] = v.id
        ? await t`update suppliers set name=${v.name},contact=${v.contact},notes=${v.notes},revision=revision+1 where id=${v.id} and revision=${v.revision ?? -1} returning id`
        : await t`insert into suppliers(name,contact,notes) values(${v.name},${v.contact},${v.notes}) returning id`
      check(saved, 'Supplier changed. Refresh inventory.', 409)
      await audit(t, uid, 'Supplier saved', null, saved.id)
    } else if (b.command === 'order') {
      const { id, supplier, lines } = z
        .object({ id: z.uuid(), supplier: z.uuid(), lines: z.array(orderLine).min(1).max(40) })
        .parse(b)
      check((await t`select id from suppliers where id=${supplier}`).length)
      const rows =
        await t`select name,id,unit from products where active and tracked and id in ${t(lines.map((x) => x.id))}`
      check(rows.length === lines.length, 'Choose each tracked item once.', 422)
      const list = lines.map((x) => ({
        ...x,
        name: rows.find((p) => p.id === x.id)!.name,
        unit: rows.find((p) => p.id === x.id)!.unit,
      }))
      const [created] =
        await t`insert into purchase_orders(id,supplier,lines,actor) values(${id},${supplier},${t.json(list)},${uid}) on conflict do nothing returning id`
      check(created, 'Check the existing order before creating another.', 409)
      await audit(t, uid, 'Purchase order saved', null, id)
    } else if (b.command === 'resolve') {
      const { id, status } = z
        .object({ id: z.uuid(), status: z.enum(['received', 'cancelled']) })
        .parse(b)
      const [order] = await t<
        Order[]
      >`update purchase_orders set status=${status},resolved=clock_timestamp(),resolved_by=${uid} where status='ordered' and id=${id} returning lines`
      check(order, 'Order already closed. Refresh inventory.', 409)
      if (status === 'received')
        for (const x of order.lines)
          await move(t, uid, x.id, { kind: 'purchase', delta: x.qty, cost: x.total, purchase: id })
      await audit(t, uid, 'Purchase order ' + status, null, id)
    } else if (b.command === 'loss') {
      const v = adjustment
        .extend({
          kind: z.enum(['damaged', 'expired', 'missing']),
          note: z.string().trim().min(1).max(180),
        })
        .parse(b)
      await move(t, uid, v.id, { kind: v.kind, delta: -v.qty, revision: v.revision, note: v.note })
    } else if (b.command === 'recipe') {
      const { service, product, amount } = z
        .object({
          service: z.string().min(1),
          product: z.uuid(),
          amount: z.number().int().min(0).max(10000000),
        })
        .parse(b)
      check(
        (await t`select 1 from products where active and supply and id=${product}`).length &&
          (await t`select 1 from services where id=${service}`).length,
      )
      if (!amount) await t`delete from recipes where service=${service} and product=${product}`
      else
        await t`insert into recipes(service,product,amount) values(${service},${product},${amount}) on conflict(service,product) do update set amount=excluded.amount`
      await audit(t, uid, 'Service supply changed', null, service + ' · ' + product + ' · ' + amount)
    } else if (b.command !== undefined) check(false, 'Unknown inventory action.', 422)
    const items = await t<
      Product[]
    >`select barcode,threshold,category,id,name,description,photo<>'' hasphoto,price,supply,tracked,quantity,unit,worth,revision from products where active order by lower(name)`
    const suppliers = await t<Supplier[]>`select * from suppliers order by lower(name)`
    const orders = await t<
      Order[]
    >`select o.id,o.created,o.status,o.lines,s.name from purchase_orders o join suppliers s on s.id=o.supplier order by o.created desc`
    const services = await t<{ id: string; name: string }[]>`select id,name from services order by name`
    const recipes = await t<
      { product: string; service: string; amount: number }[]
    >`select * from recipes order by service,product`
    return {
      outlook: await stockOutlook(t, dayOf(Date.now(), shop.zone), shop.zone),
      items,
      services,
      recipes,
      orders,
      suppliers,
      currency: shop.currency,
      zone: shop.zone,
    }
  }
  return b.command === undefined ? catalogSnapshot(run) : transaction(run)
}

export async function inventoryPhoto(uid: string | null, b: Input) {
  return catalogSnapshot(async (t) => {
    await financialOwner(t, uid)
    const [row] = await t`select photo from products where active and id=${z.uuid().parse(b.id)}`
    return { photo: row?.photo as string | undefined }
  })
}

export async function movements(uid: string | null, b: Input) {
  return catalogSnapshot(async (t) => {
    const shop = await financialOwner(t, uid)
    const id = z
      .uuid()
      .nullable()
      .parse(b.id ?? null)
    const offset = z
      .number()
      .int()
      .min(0)
      .max(10000000)
      .parse(b.offset ?? 0)
    const rows = await t<
      {
        id: string
        created: string
        actor: string
        name: string
        unit: string
        kind: string
        delta: number
        balance: number
        cost: string
        note: string
        source: string | null
      }[]
    >`select m.id,m.created,s.name actor,p.name,p.unit,m.kind,m.delta,m.balance,m.cost,m.note,coalesce(m.sale,m.purchase,m.booking) source from stock_moves m join products p on p.id=m.product join staff s on s.id=m.actor
where (${id}::uuid is null or m.product=${id}) order by m.created desc,m.id desc limit 31 offset ${offset}`
    return { rows, zone: shop.zone }
  })
}

export async function stockReport(uid: string | null) {
  return catalogSnapshot(async (t) => {
    const shop = await financialOwner(t, uid)
    check(await inventoryReady(t))
    const rows = await t<
      {
        name: string
        category: string
        barcode: string | null
        unit: string
        quantity: number
        worth: string
        purchases: string
        losses: string
        used: string
        sold: string
        revenue: string
        cogs: string
      }[]
    >`
select p.name,p.category,p.barcode,p.unit,p.quantity,p.worth,
coalesce(sum(m.cost) filter(where m.kind in ('received','purchase')),0) purchases,
coalesce(sum(-m.cost) filter(where m.kind in ('expired','damaged','missing')),0) losses,
coalesce(sum(-m.cost) filter(where m.kind='used' and c.kind is distinct from 'void'),0) used,
coalesce(sum(-m.delta) filter(where m.kind='sold' and c.kind is null),0) sold,
coalesce(sum(m.revenue) filter(where m.kind='sold' and c.kind is null),0) revenue,
coalesce(sum(-m.cost) filter(where m.kind in ('sold','void','refund') and not p.supply),0) cogs
from products p left join stock_moves m on m.product=p.id left join sale_corrections c on c.sale=m.sale
where p.tracked group by p.id order by lower(p.name)`
    return { rows, currency: shop.currency }
  })
}
