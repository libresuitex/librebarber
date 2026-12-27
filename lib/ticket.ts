export type Line = {
  kind: 'service' | 'product'
  id: string
  name: string
  price: number
  available?: number | null
  barcode?: string | null
}
export type Options = {
  tip?: number
  discount?: number
  percent?: boolean
  received?: number
  gcash?: number
}
export function ticket(items: Line[], credit: number, options: Options = {}) {
  const subtotal = items.reduce((n, i) => n + i.price, 0)
  const discount = options.percent
    ? Math.round((subtotal * (options.discount ?? 0)) / 10000)
    : (options.discount ?? 0)
  const tip = options.tip ?? 0
  const due = subtotal - credit - discount + tip
  const gcash = options.gcash ?? 0
  const cash = due - gcash
  const received = options.received ?? cash
  return { tip, items, subtotal, discount, credit, due, gcash, cash, received, change: received - cash }
}
export type Receipt = ReturnType<typeof ticket> & {
  reward?: string
  currency: string
  shop: string
  zone: string
  code: string
  barber: string
  assigned: string
}
export type Sale = {
  id: string
  created: string
  receipt: Receipt
  correction?: 'refund' | 'void' | null
  reason?: string
  corrected?: string
}

export function receiptText(sale: Sale) {
  const r = sale.receipt
  const price = (n: number) => r.currency + ' ' + (n / 100).toFixed(2)
  const at = new Date(sale.created).toLocaleString('en-GB', { timeZone: r.zone })
  return [
    r.shop,
    'Payment receipt',
    sale.correction && 'CORRECTION · ' + sale.correction.toUpperCase() + ' · ' + sale.corrected,
    sale.id,
    at + ' · ' + r.zone,
    r.code && r.code + ' · ' + r.assigned,
    '---------------------------',
    ...r.items.map((x) => x.name + ' · ' + price(x.price)),
    'Subtotal ' + price(r.subtotal),
    r.reward && 'Reward · ' + r.reward,
    r.discount && 'Discount −' + price(r.discount),
    r.credit && 'Deposit applied −' + price(r.credit),
    r.tip && 'Tip · ' + r.assigned + ' ' + price(r.tip),
    'Paid at counter ' + price(r.due),
    'Cash ' + price(r.cash),
    'GCash ' + price(r.gcash),
    'Received in cash ' + price(r.received),
    'Change ' + price(r.change),
  ]
    .filter(Boolean)
    .join('\n')
}
