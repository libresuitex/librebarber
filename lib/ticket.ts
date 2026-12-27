export type Line = { kind: 'service' | 'product'; id: string; name: string; price: number }
export type Options = { received?: number }
export function ticket(items: Line[], credit: number, options: Options = {}) {
  const subtotal = items.reduce((n, i) => n + i.price, 0)
  const due = subtotal - credit
  const cash = due
  const received = options.received ?? cash
  return { items, subtotal, credit, due, cash, received, change: received - cash }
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
