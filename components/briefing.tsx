import { ShiftPanel } from './shift-tools'
import { money, type Dashboard } from '@/lib/model'
export function Briefing({ d }: { d: Dashboard }) {
  const b = d.briefing
  if (!b) return null
  return (
    <ShiftPanel title="Today’s briefing" status={<>{b.booked} confirmed</>}>
      <div className="stack">
        <div className="operations-grid">
          {[
            ['Service value', money(b.value, d.shop.profile.currency)],
            ['Pending requests', b.requests],
            ['Deposits to review', b.reviews],
            ['Low stock', b.low ?? 'Unavailable'],
          ].map(([title, n]) => (
            <div key={title}>
              <span className="caption">{title}</span>
              <b>{n}</b>
            </div>
          ))}
        </div>
        <p>Scheduled barbers · {b.roster.join(', ') || 'None'}</p>
        <small>
          Includes completed appointments. Service value is the booked price before discounts or refunds.
        </small>
      </div>
    </ShiftPanel>
  )
}
