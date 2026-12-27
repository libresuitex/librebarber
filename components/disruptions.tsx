import { useState } from 'react'
import { clock, dateLabel, type Dashboard } from '@/lib/model'
import { api, useAction } from './ui'
export function Disruptions({
  d,
  day,
  refresh,
  open,
}: {
  d: Dashboard
  day: string
  refresh: () => Promise<void>
  open: (id: string) => void
}) {
  const action = useAction()
  const [confirm, ask] = useState(false)
  const affected = d.visits.filter(
    (v) => ['hold', 'review', 'confirmed'].includes(v.state) && v.attendance !== 'completed',
  )
  return (
    <details className="floor-group">
      <summary>{d.paused ? 'Closed for new bookings · Review visits' : 'Emergency closure'}</summary>
      <div className="stack smallgap">
        <p>
          {dateLabel(day)} · Stops new reservations and walk ins for this date only. Existing visits and
          deposits stay in place. Contact each guest yourself. Check pending requests in Requests &amp;
          deposits.
        </p>
        {affected.map((v) => (
          <button key={v.id} className="link text-left" onClick={() => open(v.id)}>
            {clock(v.starts_at)} · {v.name} · {v.state}
          </button>
        ))}
        {!affected.length && <p>No protected visits to review.</p>}
        {!confirm ? (
          <button className="btn small secondary" onClick={() => ask(true)}>
            {d.paused ? 'Reopen date' : 'Close date'}
          </button>
        ) : (
          <div className="row flex-wrap">
            <button
              className="btn small"
              disabled={action.busy}
              onClick={() =>
                action.run(async () => {
                  await api('interrupt', { day, pause: !d.paused })
                  ask(false)
                  await refresh()
                })
              }
            >
              {d.paused ? 'Confirm reopening' : 'Confirm closure'} · {dateLabel(day)}
            </button>
            <button className="link" onClick={() => ask(false)}>
              Cancel
            </button>
          </div>
        )}
        {action.feedback}
      </div>
    </details>
  )
}
