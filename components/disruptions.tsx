import { useWords } from '@/components/words'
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
  const words = useWords()

  const action = useAction()
  const [confirm, ask] = useState(false)
  const [staff, select] = useState('')
  const [suggest, set] = useState<{ id: string; name: string; time: string; barber: string }>()
  const paused = staff ? d.absent?.includes(staff) : d.paused
  const affected = d.visits.filter(
    (v) =>
      (!staff || v.barber === staff) &&
      ['hold', 'review', 'confirmed'].includes(v.state) &&
      v.attendance !== 'completed',
  )
  return (
    <details className="floor-group">
      <summary>
        {d.paused
          ? 'Closed for new bookings · Review visits'
          : words('Emergency closure or barber absence')}
      </summary>
      <div className="stack smallgap">
        <label>
          {words('Pause new bookings for')}
          <select
            value={staff}
            onChange={(e) => {
              select(e.target.value)
              ask(false)
              set(undefined)
            }}
            disabled={action.busy}
          >
            <option value="">{words('Entire shop')}</option>
            {d.team
              .filter((m) => (m.active && m.barber) || d.absent?.includes(m.id))
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {d.absent?.includes(m.id) ? ' · absent' : ''}
                </option>
              ))}
          </select>
        </label>
        <p>
          {dateLabel(day)}{' '}
          {words(
            '· Stops new reservations and walk ins for this date only. Existing visits and deposits stay in place. Contact each guest yourself. Check pending requests in Requests & deposits.',
          )}
        </p>
        {affected.map((v) => (
          <div key={v.id} className="stack smallgap">
            <button className="link text-left" onClick={() => open(v.id)}>
              {clock(v.starts_at)} · {v.name} · {v.state}
            </button>
            {staff &&
              paused &&
              v.state === 'confirmed' &&
              v.attendance === 'scheduled' &&
              !v.proposed_at &&
              (suggest?.id === v.id ? (
                <button
                  className="btn small secondary"
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      await api('propose', { id: v.id, barber: suggest.barber, time: suggest.time })
                      set(undefined)
                      await refresh()
                    }, 'Proposal saved. Ask the guest to accept it from their booking.')
                  }
                >
                  {words('Propose')} {suggest.name} · {dateLabel(suggest.time, true)}{' '}
                  {clock(suggest.time)}
                </button>
              ) : (
                <button
                  className="link"
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      const result = await api<{ name: string; time: string; barber: string }>(
                        'interrupt',
                        { day, staff, visit: v.id, pause: true },
                      )
                      set({ ...result, id: v.id })
                    })
                  }
                >
                  {words('Find replacement')}
                </button>
              ))}
          </div>
        ))}
        {!affected.length && <p>{words('No protected visits to review.')}</p>}
        {!confirm ? (
          <button className="btn small secondary" onClick={() => ask(true)}>
            {staff ? (paused ? 'Restore barber' : 'Mark absent') : paused ? 'Reopen date' : 'Close date'}
          </button>
        ) : (
          <div className="row flex-wrap">
            <button
              className="btn small"
              disabled={action.busy}
              onClick={() =>
                action.run(async () => {
                  await api('interrupt', { day, staff, pause: !paused })
                  ask(false)
                  await refresh()
                })
              }
            >
              {paused ? 'Resume bookings' : 'Confirm pause'} · {dateLabel(day)}
            </button>
            <button className="link" onClick={() => ask(false)}>
              {words('Cancel')}
            </button>
          </div>
        )}
        {action.feedback}
      </div>
    </details>
  )
}
