import { addDay, type Catalog } from '@/lib/model'

const key = 'librebarber:choices'
type Choices = { service: string; barber: string; day: string }

export function saveChoices(choices?: Choices) {
  try {
    if (choices)
      sessionStorage.setItem(key, JSON.stringify({ ...choices, expires: Date.now() + 30 * 60000 }))
    else sessionStorage.removeItem(key)
  } catch {
    /* Storage is optional in private browsing. */
  }
}
export function loadChoices(c: Catalog): Choices | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (
      !draft ||
      !Number.isFinite(draft.expires) ||
      draft.expires <= Date.now() ||
      typeof draft.day !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(draft.day) ||
      draft.day < c.today ||
      draft.day >= addDay(c.today, c.shop.days) ||
      !c.services.some((s) => s.id === draft.service) ||
      !(
        draft.barber === '' ||
        c.team.some((m) => m.id === draft.barber && m.skills.includes(draft.service))
      )
    )
      return null
    return { service: draft.service, barber: draft.barber, day: draft.day }
  } catch {
    return null
  }
}

const pendingKey = 'librebarber:pending-booking'
export function pendingBooking() {
  try {
    const p = JSON.parse(sessionStorage.getItem(pendingKey) || 'null')
    if (p?.expires > Date.now() && typeof p.key === 'string' && typeof p.proof === 'string')
      return { key: p.key, proof: p.proof }
    sessionStorage.removeItem(pendingKey)
  } catch {
    /* Closing private tabs can clear storage. */
  }
  return null
}
export async function trackBooking(key?: string, payload?: string) {
  try {
    if (!key || !payload) {
      sessionStorage.removeItem(pendingKey)
      return
    }
    const data = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload))
    const proof = Array.from(new Uint8Array(data), (n) => n.toString(16).padStart(2, '0')).join('')
    sessionStorage.setItem(pendingKey, JSON.stringify({ key, proof, expires: Date.now() + 1800000 }))
  } catch {
    /* Same-page retries still reuse the original request key. */
  }
}
