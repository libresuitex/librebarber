import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
const fixture = await provision(true)
Object.assign(process.env, fixture.env)
const { db } = await import('../lib/db')
await fixture.assertIsolated(db)
const { inventory } = await import('../lib/inventory')
const { pos } = await import('../lib/pos')
const [admin] = await db`select id from uc.staff where owner`
const owner = admin.id as string
after(async () => {
  await db.end()
  await fixture.drop()
})
const run = (b: Record<string, unknown> = {}) => inventory(owner, b)
test('owner inventory preserves existing untracked checkout products', async () => {
  await assert.rejects(inventory(null, {}))
  await assert.rejects(inventory(randomUUID(), {}))
  await pos(owner, { command: 'product', name: 'Comb', price: 10000 })
  const item = (await run()).items.find((i) => i.name === 'Comb')!
  assert.equal(item.tracked, false)
  assert.equal(item.quantity, 0)
})

const create = async (name: string, fields = {}) =>
  (await run({ command: 'item', name, price: 15000, ...fields })).items.find((i) => i.name === name)!
test('edit with version checks and separate supplies from retail', async () => {
  const clay = await create('Clay')
  const change = { command: 'item', ...clay, price: 20000, description: 'Matte finish' }
  await run(change)
  await assert.rejects(run(change))
  await create('Wash', { supply: true, unit: 'ml', price: 0 })
  assert.ok(!(await pos(owner, {})).catalog.some((i) => i.name === 'Wash'))
})

test('categories are editable and bounded', async () => {
  const item = await create('Serum', { category: ' Styling ' })
  assert.equal(item.category, 'Styling')
  await assert.rejects(create('Oil', { category: 'a'.repeat(51) }))
})

const receive = (i: { id: string; revision: number }, qty: number, total: number) =>
  run({ command: 'receive', id: i.id, revision: i.revision, qty, total })
const stock = async (id: string) => (await run()).items.find((x) => x.id === id)!
test('replenishment uses batch cost and rejects an old count', async () => {
  const x = await create('Gel')
  await receive(x, 3, 21000)
  await assert.rejects(receive(x, 3, 21000))
  await receive(await stock(x.id), 2, 24000)
  assert.equal(+(await stock(x.id)).worth, 45000)
})

const drawer = (await pos(owner, { command: 'open', amount: 0 })).drawer
const payment = (i: { id: string; price: number }, count = 1) => ({
  command: 'pay',
  drawer,
  input: {
    id: randomUUID(),
    currency: 'PHP',
    due: i.price * count,
    extras: Array.from({ length: count }, () => ({ kind: 'product', id: i.id, price: i.price })),
  },
})
const correct = (id: string, kind = 'void', restock = false) =>
  pos(owner, { command: 'correct', id, drawer, kind, restock, reason: 'Fixture', confirm: true })
test('deduct repeated lines atomically and restore once on void', async () => {
  const item = await create('Wax')
  await receive(item, 2, 18000)
  const b = payment(item, 2)
  await pos(owner, b)
  await pos(owner, b)
  assert.equal((await stock(item.id)).quantity, 0)
  await assert.rejects(pos(owner, payment(item)))
  await correct(b.input.id)
  await assert.rejects(correct(b.input.id))
  assert.equal(+(await stock(item.id)).worth, 18000)
})

test('alert thresholds include the last unit', async () => {
  const x = await create('Brush', { threshold: 1 })
  await receive(x, 1, 500)
  const row = await stock(x.id)
  assert.equal(row.threshold, row.quantity)
  await assert.rejects(create('Invalid', { threshold: -1 }))
})

test('supplier names cannot collide', async () => {
  const b = { command: 'supplier', name: 'Local', contact: '555-0100' }
  const result = await run(b)
  assert.equal(result.suppliers[0].contact, b.contact)
  await assert.rejects(run({ ...b, name: 'LOCAL' }))
})

test('receive a multi-line order only once under contention', async () => {
  const x = await create('A'),
    y = await create('B')
  const id = randomUUID()
  await run({
    command: 'order',
    id,
    supplier: (await run()).suppliers[0].id,
    lines: [x, y].map((i) => ({ id: i.id, qty: 4, total: 6000 })),
  })
  const receiveOrder = () => run({ command: 'resolve', id, status: 'received' })
  const result = await Promise.allSettled([receiveOrder(), receiveOrder()])
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal((await stock(x.id)).quantity, 4)
  assert.equal(+(await stock(y.id)).worth, 6000)
})

test('movement history isolates private actor and cost information', async () => {
  const { movements } = await import('../lib/inventory')
  await assert.rejects(movements(null, {}))
  const x = await create('Cape')
  await receive(x, 7, 4567)
  const { rows } = await movements(owner, { id: x.id })
  assert.equal(rows[0].balance, 7)
  assert.equal(rows.length, 1)
  assert.equal(+rows[0].cost, 4567)
})

test('loss removes weighted value without negative quantities', async () => {
  const item = await create('Blades')
  await receive(item, 3, 100)
  const loss = { command: 'loss', kind: 'expired', id: item.id, revision: 1, note: 'Past date' }
  await assert.rejects(run({ ...loss, qty: 4 }))
  await run({ ...loss, qty: 2 })
  assert.equal(+(await stock(item.id)).worth, 33)
})

test('gross profit uses cost at sale and allocated discounts', async () => {
  const { finance } = await import('../lib/finance')
  const x = await create('Oil')
  await receive(x, 2, 18000)
  const b = payment(x, 2)
  await pos(owner, { ...b, input: { ...b.input, discount: 1000, due: 29000 } })
  const report = (await finance(owner)).register
  assert.equal(report.productProfit, 11000)
  assert.equal(report.productCost, 18000)
  await correct(b.input.id, 'refund', true)
  assert.equal((await finance(owner)).register.productProfit, 0)
  assert.equal(+(await stock(x.id)).worth, 18000)
})

test('completion deducts once and extras consume independently', async () => {
  const { reserve } = await import('../lib/reservations')
  const { dayOf, midnight, addDay, minute } = await import('../lib/model')
  const day = dayOf(Date.now())
  const [barber] = await db`select id from uc.staff where name='Marco'`
  const supply = await create('Lotion', { supply: true, unit: 'ml', price: 0 })
  await run({ command: 'recipe', service: 'regular', product: supply.id, amount: 5 })
  const b = (await reserve(
    'walk',
    {
      source: 'walk-in',
      time: new Date(midnight(addDay(day, 2)) + 600 * minute).toISOString(),
      barber: barber.id,
      service: 'regular',
      price: 12000,
      deposit: 5000,
      duration: 30,
      cleanup: 0,
      key: randomUUID(),
      name: 'Fixture',
      phone: '09000000001',
    },
    { uid: owner },
  )) as { id: string }
  await db`update uc.bookings set starts_at=starts_at-interval '2 days',ends_at=ends_at-interval '2 days',blocked_until=blocked_until-interval '2 days' where id=${b.id}`
  const attend = (status: string) => reserve('attendance', { id: b.id, status }, { uid: owner })
  await attend('checked-in')
  await attend('in-service')
  await assert.rejects(attend('completed'), /Check stock/)
  await receive(supply, 20, 200)
  await attend('completed')
  await attend('completed')
  assert.equal((await stock(supply.id)).quantity, 15)
  const id = randomUUID()
  await pos(owner, {
    drawer,
    command: 'pay',
    input: {
      booking: b.id,
      id,
      currency: 'PHP',
      due: 24000,
      extras: [{ kind: 'service', id: 'regular', price: 12000 }],
    },
  })
  assert.equal((await stock(supply.id)).quantity, 10)
  await correct(id)
  assert.equal((await stock(supply.id)).quantity, 15)
  await db`update uc.stock_moves set created=created-interval '1 day' where product=${supply.id}`
  const outlook = (await run()).outlook.find((x) => x.id === supply.id)
  assert.equal(outlook?.used, 5)
  assert.equal(outlook?.days, 84)
})

test('barcodes preserve leading zeroes and reject duplicate assignments', async () => {
  const item = await create('Wax stick', { barcode: '00123456' })
  await assert.rejects(create('Other stick', { barcode: '00123456' }))
  assert.equal((await pos(owner, {})).catalog.find((x) => x.id === item.id)?.barcode, '00123456')
})

test('report includes batch costs and excludes voided retail revenue', async () => {
  const { stockReport } = await import('../lib/inventory')
  await assert.rejects(stockReport(null))
  const x = await create('Scissors')
  await receive(x, 2, 12000)
  const paymentData = payment(x)
  await pos(owner, paymentData)
  const report = async () => (await stockReport(owner)).rows.find((i) => i.name === x.name)!
  assert.equal(+(await report()).cogs, 6000)
  assert.equal(+(await report()).purchases, 12000)
  await correct(paymentData.input.id)
  assert.equal(+(await report()).revenue, 0)
  assert.equal(+(await report()).cogs, 0)
})
test('two purchases competing for the last unit commit one complete transaction', async () => {
  const x = await create('Last jar')
  await receive(x, 1, 8000)
  const requests = [payment(x), payment(x)]
  const results = await Promise.allSettled(requests.map((b) => pos(owner, b)))
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  const sales = await db`select id from uc.sales where id in ${db(requests.map((b) => b.input.id))}`
  assert.equal(sales.length, 1)
  assert.equal((await stock(x.id)).quantity, 0)
  await correct(sales[0].id, 'refund')
  assert.equal((await stock(x.id)).quantity, 0)
})
test('multi-item shortage rolls back every stock change', async () => {
  const a = await create('First line'),
    b = await create('Out of stock')
  await receive(a, 2, 900)
  const sale = payment(a)
  sale.input.extras.push(...payment(b).input.extras)
  sale.input.due += b.price
  await assert.rejects(pos(owner, sale), /Check stock/)
  assert.equal((await stock(a.id)).quantity, 2)
  assert.equal((await db`select id from uc.sales where id=${sale.input.id}`).length, 0)
})
test('product photos remain private and invalid images are rejected', async () => {
  const { inventoryPhoto } = await import('../lib/inventory')
  const { default: sharp } = await import('sharp')
  const jpeg = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#2448ed' } })
    .jpeg()
    .toBuffer()
  const x = await create('Photo item', { photo: 'data:image/jpeg;base64,' + jpeg.toString('base64') })
  const photo = await inventoryPhoto(owner, { id: x.id })
  assert.ok(photo.photo?.startsWith('data:image/webp;base64,'))
  await assert.rejects(inventoryPhoto(null, { id: x.id }))
  await assert.rejects(create('Invalid image', { photo: 'data:image/jpeg;base64,invalid' }))
})
test('staff cannot change counts, see costs or rewrite history', async () => {
  const [user] = await db`select id from uc.staff where active and not owner limit 1`
  const x = await create('Private')
  await assert.rejects(
    inventory(user.id, { command: 'receive', id: x.id, revision: 0, qty: 1, total: 100 }),
  )
  const { stockReport, movements } = await import('../lib/inventory')
  await assert.rejects(stockReport(user.id))
  await assert.rejects(movements(user.id, {}))
  assert.equal((await stock(x.id)).quantity, 0)
  await assert.rejects(
    db.begin(async (t) => {
      await t`set local role urban_runtime`
      await t`delete from uc.stock_moves where false`
    }),
    { code: '42501' },
  )
})
