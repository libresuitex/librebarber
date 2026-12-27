export type Line = { kind: 'service' | 'product'; id: string; name: string; price: number }
export type Options = { discount?: number; percent?: boolean; received?: number; gcash?: number }
export function ticket(items: Line[], credit: number, options: Options = {}) {
  const subtotal = items.reduce((n, i) => n + i.price, 0)
  const discount = options.percent
    ? Math.round((subtotal * (options.discount ?? 0)) / 10000)
    : (options.discount ?? 0)
  const due = subtotal - credit - discount
  const gcash = options.gcash ?? 0
  const cash = due - gcash
  const received = options.received ?? cash
  return { items, subtotal, discount, credit, due, gcash, cash, received, change: received - cash }
}
export type Receipt = ReturnType<typeof ticket> & {
  currency: string
  shop: string
  zone: string
  code: string
  barber: string
  assigned: string
}
export type Sale = { id: string; created: string; receipt: Receipt }
