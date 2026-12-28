import { coverageAdvice } from '@/lib/coverage'
import { dateLabel, weekday, type Dashboard } from '@/lib/model'
export function Forecast({ d }: { d: Dashboard }) {
  const week = d.briefing?.week
  if (!week || !d.weeklyWorkload) return null
  return (
    <details className="panel">
      <summary>Seven day demand forecast</summary>
      <div className="stack mt-4">
        <small>
          Minutes of barber time including cleanup. Estimates use at least three matching days with
          completed cuts in the last four weeks.
        </small>
        <a className="link" href="/staff/team">
          Review staffing and chairs
        </a>
        {d.weeklyWorkload.map((row) => {
          const outlook = coverageAdvice(row.barbers, week.minutes[weekday(row.day)])
          return (
            <div key={row.day}>
              <strong>{dateLabel(row.day, true)}</strong>
              <p>
                {row.reserved} reserved · {row.capacity} available in shifts ·{' '}
                {outlook.expected === null ? 'Building history' : outlook.expected + ' estimated'}
              </p>
              {outlook.gap > 0 && (
                <p className="info">
                  {row.capacity === 0
                    ? 'No scheduled capacity. Check closures before adding hours.'
                    : 'Consider ' +
                      Math.ceil(outlook.gap / 15) * 15 +
                      ' more barber minutes. Check chair availability first.'}
                </p>
              )}
              {outlook.busy > 0 && (
                <p>
                  Review overloaded schedules ·{' '}
                  {row.barbers
                    .filter((m) => m.reserved > m.capacity)
                    .map((m) => m.name)
                    .join(', ')}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </details>
  )
}
