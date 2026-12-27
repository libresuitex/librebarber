import { useWords } from '@/components/words'
import { ShiftPanel } from './shift-tools'
import Link from 'next/link'
import type { Dashboard } from '@/lib/model'
import { lateMinutes } from '@/lib/staff-ops'

export function DayCenter({ d }: { d: Dashboard }) {
  const words = useWords()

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
    <ShiftPanel
      title={words('Notifications')}
      status={
        <>
          {active.length
            ? active.length === 1
              ? '1 area to check'
              : active.length + ' areas to check'
            : 'All clear'}
        </>
      }
    >
      <div className="stack">
        {active.map(([label, count, href]) => (
          <Link key={label} className="link" href={href}>
            {label} · {count}
          </Link>
        ))}
        {!active.length && <p>{words('No new issues in the queues you manage.')}</p>}
      </div>
    </ShiftPanel>
  )
}

export function ClosingChecklist({ d }: { d: Dashboard }) {
  const words = useWords()

  if (!d.closing || !d.notices) return null
  const { checkout, drawers } = d.closing
  const checks: [string, number | null, string][] = [
    [
      'Unfinished visits today',
      d.floor?.filter((v) => v.attendance !== 'completed').length ?? 0,
      '#shop-floor',
    ],
    ['Completed visits awaiting checkout', checkout, drawers === null ? '/staff/reports' : '/staff/pos'],
    ['Deposits to review', d.notices.reviews, '/staff/requests'],
    ['Open payment cases', d.notices.cases, '/staff/requests'],
    [d.role === 'owner' ? 'Open drawers' : 'Your open drawers', drawers, '/staff/pos'],
  ]
  const open = checks.filter(([, n]) => n !== 0).length
  return (
    <ShiftPanel
      title={words('Closing checklist')}
      status={<>{open ? open + ' remaining' : words('Clear')}</>}
    >
      <div className="stack">
        {checks.map(([label, n, url]) => (
          <div className="row flex-wrap" key={label}>
            {n === 0 ? (
              <span>✓ {label}</span>
            ) : n === null || (url === '/staff/reports' && d.role !== 'owner') ? (
              <span>
                {label} {words('· Check with owner')}
              </span>
            ) : (
              <Link className="link" href={url}>
                {label} · {n}
              </Link>
            )}
          </div>
        ))}
        <small>
          {words('Visit checks cover today. Payment reviews and drawers include previous days.')}
        </small>
        {d.role === 'owner' && (
          <Link href="/staff/reports" className="link">
            {words('Review daily totals')}
          </Link>
        )}
      </div>
    </ShiftPanel>
  )
}
