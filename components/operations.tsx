import { useState } from 'react'
import { useLoad, LoadState } from './ui'
import type { operations } from '@/lib/operations'
import { clock, dateLabel } from '@/lib/model'

export function Operations() {
  const [open, set] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof operations>>>('operations', {}, 60000, open)
  const d = l.data
  return (
    <details className="panel" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>System health</summary>
      {open &&
        (!d || l.error ? (
          <LoadState {...l} />
        ) : (
          <div className="stack smallgap">
            <p>Database connected · Checked at {clock(d.checked)}</p>
            <p>Email reminders · {d.email ? 'Configured' : 'Off or missing settings'}</p>
            <p>Device reminders · {d.push ? 'Configured' : 'Off or missing settings'}</p>
            <p>Upcoming visits with failed email reminders · {d.failed}</p>
            <p>
              Last recorded snapshot ·{' '}
              {d.saved ? dateLabel(d.saved, true) + ' ' + clock(d.saved) : 'No report yet'}
            </p>
            <small>Configuration alone does not confirm delivery. Test with a consenting account.</small>
            <button className="btn small secondary" onClick={() => void l.refresh()}>
              Check again
            </button>
          </div>
        ))}
    </details>
  )
}
