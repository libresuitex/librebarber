import { Updates } from './updates'
import { Doctor } from './doctor'
import { useState } from 'react'
import { Privacy } from './privacy'
import { api, useAction, useLoad, LoadState } from './ui'
import type { operations } from '@/lib/operations'
import { clock, dateLabel } from '@/lib/model'

export function Operations() {
  const [open, toggle] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof operations>>>('operations', {}, 60000, open)
  const d = l.data
  const retry = useAction()
  return (
    <>
      <Privacy owner />
      <a className="link" href="/help" target="_blank" rel="noreferrer">
        Troubleshoot a shop problem
      </a>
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
            <Doctor />
            <Updates />
            <Cleanup />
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
            <h3>Notification delivery</h3>
            <p>Email reminders · {d.email ? 'Configured' : 'Off or missing settings'}</p>
            <p>Device reminders · {d.push ? 'Configured' : 'Off or missing settings'}</p>
            <p>Upcoming visits with failed email reminders · {d.failed}</p>
            {d.failed > 0 && (
              <p>
                Only confirmed visits due within 24 hours can be retried. Showing up to ten, earliest
                first.
              </p>
            )}
            {retry.feedback}
            {d.due.map((r) => (
              <div key={r.id} className="row flex-wrap">
                <span>
                  {r.title} · {dateLabel(r.starts_at)} {clock(r.starts_at)} · {r.attempts} attempts
                </span>
                {d.email && (
                  <button
                    className="btn secondary small"
                    disabled={retry.busy}
                    onClick={() =>
                      retry.run(async () => {
                        const result = await api<{ sent: number; failed: number }>('reminder-retry', {
                          id: r.id,
                        })
                        await l.refresh()
                        retry.say(
                          result.sent
                            ? 'Email accepted for delivery.'
                            : result.failed
                              ? 'Delivery failed. Check your email settings.'
                              : 'Already processed or no longer due.',
                        )
                      })
                    }
                  >
                    Retry failed email
                  </button>
                )}
              </div>
            ))}
            <h3>Backups</h3>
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
function Cleanup() {
  const a = useAction()
  const [preview, set] = useState<{
    holds: number
    sessions: number
    notifications: number
    errors: number
  }>()
  return (
    <details>
      <summary>Clean up temporary records</summary>
      <p>
        Expire overdue holds and sessions. Clear expired rate limits and old error and device delivery
        logs after 30 days. All visits, payments and receipts stay on file.
      </p>
      {preview && (
        <p>
          {preview.holds} holds · {preview.sessions} sessions · {preview.notifications} device logs ·{' '}
          {preview.errors} error totals
        </p>
      )}
      {a.feedback}
      <button
        className="btn secondary small"
        disabled={a.busy}
        onClick={() =>
          a.run(async () => {
            if (!preview) {
              set(await api('cleanup'))
              return
            }
            await api('cleanup', { confirm: true })
            set(undefined)
            a.say('Cleanup finished.')
          })
        }
      >
        {preview ? 'Confirm cleanup' : 'Preview cleanup'}
      </button>
      {preview && (
        <button className="link" onClick={() => set(undefined)}>
          Cancel
        </button>
      )}
    </details>
  )
}
