import { Opening } from './opening'
import { Forecast } from './forecast'
import { useWords } from '@/components/words'
import { ShiftPanel } from './shift-tools'
import { money, type Dashboard } from '@/lib/model'
export function Briefing({ d }: { d: Dashboard }) {
  const words = useWords()

  const b = d.briefing
  if (!b) return null
  const { peak, sales } = b.insights ?? {}
  return (
    <ShiftPanel
      title={words('Today’s briefing')}
      status={
        <>
          {b.booked} {words('confirmed')}
        </>
      }
    >
      <div className="stack">
        <Opening d={d} />
        <div className="operations-grid">
          {[
            ['Service value', money(b.value, d.shop.profile.currency)],
            ['Pending requests', b.requests],
            ['Deposits to review', b.reviews],
            ['Low stock', b.low ?? 'Unavailable'],
          ].map(([title, n]) => (
            <div key={title}>
              <span className="caption">{words(String(title))}</span>
              <b>{n}</b>
            </div>
          ))}
        </div>
        <p>
          {words('Scheduled barbers ·')} {b.roster.join(', ') || 'None'}
        </p>
        <Forecast d={d} />
        {b.week && (
          <details className="panel">
            <summary>Last seven full days</summary>
            {sales && (
              <div className="info">
                <strong>Checkout sales · {money(sales.week, d.shop.profile.currency)}</strong>
                <p>Previous week · {money(sales.prior, d.shop.profile.currency)}</p>
                <small>Excludes deposits, tips and reversed sales.</small>
              </div>
            )}
            <p>
              {b.week.current.cuts} cuts · {money(b.week.current.value, d.shop.profile.currency)} in
              booked service prices · {b.week.guests} distinct customer accounts
            </p>
            <p>
              Previous week · {b.week.previous.cuts} cuts ·{' '}
              {money(b.week.previous.value, d.shop.profile.currency)}
            </p>
            <small>
              Completed visits only. Prices exclude adjustments. Guest visits without accounts count
              toward cuts only.
            </small>
          </details>
        )}
        <section className="panel stack smallgap">
          <strong>{words('Staffing today')}</strong>
          <p>
            {b.coverage.reserved} / {b.coverage.capacity} {words('barber minutes reserved')}
          </p>
          <small>
            {b.coverage.expected === null
              ? words('Using reservations until three comparable weekdays have visits.')
              : words('Average minutes on recent matching weekdays') + ' · ' + b.coverage.expected}
          </small>
          <p>
            {b.coverage.gap
              ? words('Consider adding coverage in minutes') + ' · ' + b.coverage.gap
              : b.coverage.busy
                ? words('Review overloaded shifts before adding visits.')
                : words('Planned minutes cover expected demand. Check individual time slots.')}
          </p>
        </section>
        <details className="panel stack smallgap">
          <summary>{words('Shop insights · last 28 full days')}</summary>
          {peak ? (
            <p>
              {words(
                ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
                  peak.weekday
                ],
              )}{' '}
              {words('at')} {peak.hour.toString().padStart(2, '0')}:00 · {peak.cuts}{' '}
              {words('completed cuts across')} {peak.weeks} {words('weeks with up to')} {peak.staff}{' '}
              {words('barbers. Review break coverage for this hour before adding staff.')}
            </p>
          ) : (
            <p>
              {words(
                'We’ll flag busy hours after the same weekday and hour has visits in three separate weeks.',
              )}
            </p>
          )}
          {!!sales?.count && (
            <p>
              {words('Average checkout ·')}{' '}
              {money(Math.round(sales.net / sales.count), d.shop.profile.currency)} {words('across')}{' '}
              {sales.count}{' '}
              {words(
                'sales. Excludes deposits, tips and reversed sales. Compare this with your service prices before changing discounts.',
              )}
            </p>
          )}
        </details>
        <small>
          {words(
            'Includes completed appointments. Service value is the booked price before discounts or refunds.',
          )}
        </small>
      </div>
    </ShiftPanel>
  )
}
