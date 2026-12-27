import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
import { addDay, midnight, minute, dayOf } from '../lib/model'
const fixture = await provision()
Object.assign(process.env, fixture.env)
const { db, transaction, plan } = await import('../lib/db')
const { reserve } = await import('../lib/reservations')

after(async () => {
  await db.end()
  await fixture.drop()
})
const p = await transaction(plan),
  today = dayOf(p.now)
const id = (name: string) => p.team.find((m) => m.name === name)!.id
const owner = { uid: id('Owner') },
  marco = { uid: id('Marco') },
  luis = { uid: id('Luis') },
  anon = { uid: null }
const { pos } = await import('../lib/pos')
const { finance, recordFinance } = await import('../lib/finance')
const drawer = (await pos(owner.uid, { command: 'open', amount: 1000 })).drawer
const run = (b: Record<string, unknown> = {}) => pos(owner.uid, { drawer, ...b })
test('register permissions', async () => {
  await assert.rejects(pos(null, {}))
  await assert.rejects(pos(luis.uid, {}))
  assert.equal((await run()).owner, true)
})

const at = (d: number, m = 600) => new Date(midnight(addDay(today, d)) + m * minute).toISOString()
let seq = 0
const body = (time: string, barber: string = '', service = 'regular', mode = 'hold') => ({
  time,
  barber,
  service,
  mode,
  price: service === 'regular' ? 12000 : 10000,
  deposit: 5000,
  duration: 30,
  cleanup: 0,
  key: randomUUID(),
  name: 'Fixture ' + seq,
  phone: '090' + String(++seq).padStart(8, '0'),
})
async function book(
  b: ReturnType<typeof body> & { reminderEmail?: string },
  who: { uid: string | null } = anon,
) {
  return (await reserve('book', b, who)) as { id: string; token: string }
}
const guest = (v: { token: string }) => ({ uid: null, guest: v.token })
async function paid(v: { id: string; token: string }, ref: string) {
  await reserve('claim', { id: v.id, reference: ref }, guest(v))
  const details = await reserve('reference', { id: v.id }, owner)
  return { id: v.id, ...details, matched: true }
}

test('apply a verified deposit once', async () => {
  const confirmed = await book(body(at(2), marco.uid))
  const data = await paid(confirmed, 'sim 009981')
  await reserve('verify', data, owner)

  await db`update uc.bookings set starts_at=starts_at-interval '3 days',ends_at=ends_at-interval '3 days',blocked_until=blocked_until-interval '3 days' where id=${confirmed.id}`
  for (const status of ['checked-in', 'in-service', 'completed'])
    await reserve('attendance', { id: confirmed.id, status }, owner)
  const input = { booking: confirmed.id, id: randomUUID(), currency: 'PHP', due: 7000 }
  const pay = (changes = {}) =>
    run({ command: 'pay', day: addDay(today, -1), input: { ...input, ...changes } })
  await assert.rejects(pay({ due: 12000 }))
  const extras = [{ id: 'student', price: 10000, kind: 'service' }]
  await assert.rejects(pay({ extras: [{ ...extras[0], price: 0 }] }))
  const combined = { extras, tip: 2000, due: 19000 }
  const result = await pay(combined)
  const day = addDay(today, -1)
  const past = await finance(owner.uid, { day })
  assert.equal(past.net, 12000)
  assert.equal(past.balances.length, 0)
  await assert.rejects(
    recordFinance(owner.uid, {
      day,
      currency: 'PHP',
      revision: null,
      value: { kind: 'tender', booking: confirmed.id, amount: 7000, method: 'Cash' },
    }),
  )
  const now = await finance(owner.uid, { day: today })
  assert.equal(now.net, 10000)
  assert.equal(now.drawer.expected, 19000)
  assert.equal(now.gcash.expected, 5000)
  assert.equal(now.register.tips, 2000)
  const { receiptText } = await import('../lib/ticket')
  const slip = receiptText(result.sale!)
  assert.match(slip, /Paid at counter PHP 190.00/)
  assert.match(slip, /Deposit applied −PHP 50.00/)
  assert.ok(!slip.includes('009981'))
  assert.equal(result.sale?.receipt.barber, marco.uid)
  assert.equal(result.sale?.receipt.tip, 2000)
  assert.equal(result.sale?.receipt.items.length, 2)
  assert.equal(result.sale?.receipt.credit, 5000)
  assert.deepEqual((await pay(combined)).sale, result.sale)
  await assert.rejects(pay({ id: randomUUID() }))
})

async function retail() {
  const product = (await run({ command: 'product', name: randomUUID(), price: 10000 })).catalog.filter(
    (x) => x.kind === 'product',
  )
  const item = product[0]
  return { id: randomUUID(), currency: 'PHP', due: 10000, extras: [item] }
}
const sell = (input: object) => run({ command: 'pay', input })
test('standalone product sales preserve historical prices', async () => {
  const input = await retail()
  const result = await sell(input)
  assert.equal(result.sale?.receipt.items[0].price, 10000)
  await run({ command: 'retire', id: input.extras[0].id })
  await assert.rejects(sell({ ...input, id: randomUUID() }))
})

test('reject short cash and calculate change in minor units', async () => {
  const input = await retail()
  await assert.rejects(sell({ ...input, received: 9999 }))
  assert.equal((await sell({ ...input, received: 15050 })).sale?.receipt.change, 5050)
})

test('split cash with a confirmed wallet payment', async () => {
  const input = { ...(await retail()), gcash: 4500 }
  await assert.rejects(sell(input))
  await assert.rejects(sell({ ...input, verified: true, gcash: 10001 }))
  const result = await sell({ ...input, verified: true, received: 6000 })
  assert.equal(result.sale?.receipt.cash, 5500)
  assert.equal(result.sale?.receipt.change, 500)
})

test('discounts use full subtotal and integer rounding', async () => {
  const input = await retail()
  await assert.rejects(sell({ ...input, discount: 10100, percent: true, due: 0 }))
  assert.equal(
    (await sell({ ...input, discount: 1250, percent: true, due: 8750 })).sale?.receipt.discount,
    1250,
  )
  assert.equal(
    (await sell({ ...input, id: randomUUID(), discount: 345, due: 9655 })).sale?.receipt.due,
    9655,
  )
})

test('tips require a barber visit', async () => {
  await assert.rejects(sell({ ...(await retail()), tip: 100, due: 10100 }))
})

test('search historical receipts by partial ID', async () => {
  const input = await retail()
  await sell(input)
  const result = await run({ history: true, search: input.id.slice(0, 16).toUpperCase() })
  assert.deepEqual(
    result.history.map((x) => x.id),
    [input.id],
  )
  assert.equal((await run({ history: true, search: input.id, page: 1 })).history.length, 0)
})

test('a reasoned correction keeps the original receipt and cannot run twice', async () => {
  const input = await retail()
  await sell(input)
  const b = {
    command: 'correct',
    id: input.id,
    kind: 'refund',
    confirm: true,
    reason: 'Returned product',
  }
  await assert.rejects(run({ ...b, reason: ' ' }))
  await assert.rejects(pos(luis.uid, b))
  await run(b)
  await assert.rejects(run({ ...b, kind: 'void' }))
  const [row] = (await run({ history: true, search: input.id })).history
  assert.equal(row.correction, 'refund')
  assert.equal(row.receipt.due, 10000)
})

test('closing counts cash net of change and corrections once', async () => {
  await assert.rejects(run({ command: 'open', amount: 0 }))
  const report = await finance(owner.uid, { day: today })
  assert.equal(report.register.refunds, 10000)
  assert.equal(report.register.discounts, 1595)
  assert.equal(report.gcash.expected, 9500)
  assert.equal(report.net, 10000 + 60000 - 1595)

  const result = await run({ command: 'close', amount: 50000 })
  const shift = result.shifts.find((s) => s.id === drawer)!
  assert.equal(Number(shift.expected), 1000 + 19000 + 10000 + 10000 + 5500 + 8750 + 9655 + 10000)
  await assert.rejects(run({ command: 'close', amount: 50000 }))
  await assert.rejects(sell(await retail()))
})
