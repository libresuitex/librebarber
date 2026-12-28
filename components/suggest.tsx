import { useState } from 'react'
import { dateLabel, clock } from '@/lib/model'
import { useLoad, LoadState } from './ui'
import { useWords } from './words'
export function Suggest({
  service,
  barber,
  user,
  choose,
}: {
  service: string
  barber: string
  user: boolean
  choose: (time: string) => void
}) {
  const words = useWords()
  const [open, setOpen] = useState(false)
  const [preference, set] = useState('morning')
  const l = useLoad<{ matches: string[] }>(
    'suggest',
    { service, barber: barber || null, preference },
    0,
    open,
  )
  return (
    <details className="panel" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{words('Suggest times this week')}</summary>
      {open && (
        <div className="stack smallgap">
          <label>
            {words('Preferred time')}
            <select
              aria-controls="suggestion-status"
              value={preference}
              onChange={(e) => set(e.target.value)}
            >
              <option value="morning">{words('Before noon')}</option>
              <option value="afternoon">{words('Noon or later')}</option>
              {user && <option value="usual">{words('Near my usual time for this cut')}</option>}
            </select>
          </label>
          <small>
            {words('One option per day for the next seven days. Choose a time to review it.')}
          </small>
          <span id="suggestion-status" role="status" aria-atomic="true" className="sr-only">
            {l.data && !l.loading && !l.error && l.data.matches.length > 0
              ? words('Available suggestions') + ' · ' + l.data.matches.length
              : ''}
          </span>
          {l.loading || l.error || !l.data ? (
            <LoadState {...l} />
          ) : l.data.matches.length ? (
            l.data.matches.map((time) => (
              <button className="btn secondary" type="button" key={time} onClick={() => choose(time)}>
                {dateLabel(time, true)} · {clock(time)}
              </button>
            ))
          ) : (
            <p role="status">{words('No match. Try another preference or browse all times.')}</p>
          )}
        </div>
      )}
    </details>
  )
}
