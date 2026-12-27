import { ShiftPanel } from './shift-tools'
import { money, type Dashboard } from '@/lib/model'
export function Briefing({ d }: { d: Dashboard }) {
  const b = d.briefing
  if (!b) return null
  const { peak, sales } = b.insights ?? {}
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
        <details className="panel stack smallgap">
          <summary>Shop insights · last 28 full days</summary>
          {peak ? (
            <p>
              {
                ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
                  peak.weekday
                ]
              }{' '}
              at {peak.hour.toString().padStart(2, '0')}:00 · {peak.cuts} completed cuts across{' '}
              {peak.weeks} weeks with up to {peak.staff} barbers. Review break coverage for this hour
              before adding staff.
            </p>
          ) : (
            <p>
              We’ll flag busy hours after the same weekday and hour has visits in three separate weeks.
            </p>
          )}
          {!!sales?.count && (
            <p>
              Average checkout · {money(Math.round(sales.net / sales.count), d.shop.profile.currency)}{' '}
              across {sales.count} sales. Excludes deposits, tips and reversed sales. Compare this with
              your service prices before changing discounts.
            </p>
          )}
        </details>
        <small>
          Includes completed appointments. Service value is the booked price before discounts or refunds.
        </small>
      </div>
    </ShiftPanel>
  )
}
