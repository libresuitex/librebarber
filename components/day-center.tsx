import Link from 'next/link'
import type { Dashboard } from '@/lib/model'
import { lateMinutes } from '@/lib/staff-ops'

export function DayCenter({ d }: { d: Dashboard }) {
  const n = d.notices
  if (!n) return null
  const items: [string, number, string][] = [
    ['Booking requests', n.requests, '/staff/requests'],
    ['Deposits awaiting review', n.reviews, '/staff/requests'],
    ['Open payment cases', n.cases, '/staff/requests'],
    [
      'Late arrivals',
      d.floor?.filter((v) => lateMinutes(v.starts_at, v.attendance, d.now) > 0).length ?? 0,
      '#shop-floor',
    ],
    ['Low stock', d.briefing?.low ?? 0, '/staff/inventory'],
  ]
  const active = items.filter(([, count]) => count > 0)
  return (
    <details className="floor-group">
      <summary>
        Notifications · {active.length ? active.length + ' areas to check' : 'All clear'}
      </summary>
      <div className="stack mt-4">
        {active.map(([label, count, href]) => (
          <Link key={label} className="link" href={href}>
            {label} · {count}
          </Link>
        ))}
        {!active.length && <p>No new issues in the queues you manage.</p>}
      </div>
    </details>
  )
}
