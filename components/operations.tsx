import { useState } from 'react'
import { Privacy } from './privacy'
import { useLoad, LoadState } from './ui'
import type { operations } from '@/lib/operations'
import { clock, dateLabel } from '@/lib/model'

export function Operations() {
  const [open, toggle] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof operations>>>('operations', {}, 60000, open)
  const d = l.data
  return (
    <>
      <Privacy owner />
      <details className="panel" onToggle={(e) => toggle(e.currentTarget.open)}>
        <summary>System health{d?.warning ? ' · Check backups' : ''}</summary>
        <p>
          <a href="/pilot" target="_blank" rel="noreferrer" className="link">
            Run a practice shift with an owner
          </a>
        </p>
        <a href="/device-check" target="_blank" rel="noreferrer" className="link">
          Run a device check
        </a>
        {!d || l.error ? (
          <LoadState {...l} />
        ) : (
          <div className="stack smallgap">
            <p>Database connected · Checked at {clock(d.checked)}</p>
            <h3>Server errors · Last 7 days</h3>
            {!d.incidents.length ? (
              <p>No errors recorded.</p>
            ) : (
              d.incidents.map((i) => (
                <p key={i.area}>
                  {i.area} · {i.hits} failed · Last seen {new Date(i.latest).toLocaleString()}
                </p>
              ))
            )}
            <small>
              Database outages can prevent logging. Check your host if the site is unreachable.
            </small>
            <p>Email reminders · {d.email ? 'Configured' : 'Off or missing settings'}</p>
            <p>Device reminders · {d.push ? 'Configured' : 'Off or missing settings'}</p>
            <p>Upcoming visits with failed email reminders · {d.failed}</p>
            <p>
              Last recorded snapshot ·{' '}
              {d.saved ? dateLabel(d.saved, true) + ' ' + clock(d.saved) : 'No report yet'}
            </p>
            {d.warning && (
              <div role="status" className="alert">
                {d.warning}
              </div>
            )}
            <small>Tracks LibreBarber snapshots only. Check provider backups separately.</small>
            <small>Configuration alone does not confirm delivery. Test with a consenting account.</small>
            <button className="btn small secondary" onClick={() => void l.refresh()}>
              Check again
            </button>
          </div>
        )}
      </details>
    </>
  )
}
