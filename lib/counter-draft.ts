import type { Line } from './ticket'
import type { Register } from './pos'
import { z } from 'zod'
const draftSchema = z.object({
  expires: z.number(),
  id: z.string().min(1),
  price: z.number(),
  credit: z.number(),
  currency: z.string(),
  extras: z
    .array(z.object({ id: z.string(), kind: z.enum(['product', 'service']), price: z.number() }))
    .max(40),
})
export function recoverDraft(raw: string, d: Pick<Register, 'currency' | 'visits' | 'catalog'>) {
  const v = draftSchema.safeParse(JSON.parse(raw))
  if (!v.success || v.data.expires <= Date.now() || v.data.currency !== d.currency) return null
  const { id, price, credit, extras } = v.data
  const visit = d.visits.find((x) => x.id === id)
  if (id !== 'retail' && (!visit || visit.price !== price || visit.credit !== credit)) return null
  const lines: Line[] = []
  for (const line of extras) {
    const item = d.catalog.find(
      (x) => x.kind === line.kind && x.id === line.id && x.price === line.price,
    )
    if (
      !item ||
      (!visit && item.kind !== 'product') ||
      (item.available != null && lines.filter((x) => x === item).length >= item.available)
    )
      return null
    lines.push(item)
  }
  return { id, lines }
}
