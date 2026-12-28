import { RecoveryPlan } from './recovery-plan'
import { useWords } from '@/components/words'
import { Updates } from './updates'
import { Doctor } from './doctor'
import { useState } from 'react'
import { Privacy } from './privacy'
import { api, useAction, useLoad, LoadState } from './ui'
import type { operations } from '@/lib/operations'
import { clock, dateLabel } from '@/lib/model'

export function Operations({ uid }: { uid: string }) {
  const words = useWords()

  const [open, toggle] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof operations>>>('operations', {}, 60000, open)
  const d = l.data
  const retry = useAction()
  return (
    <>
      <Privacy owner />
      <a className="link" href="/help" target="_blank" rel="noreferrer">
        {words('Troubleshoot a shop problem')}
      </a>
      <details className="panel" onToggle={(e) => toggle(e.currentTarget.open)}>
        <summary>
          {words('System health')}
          {d?.warning ? ' · Check backups' : ''}
        </summary>
        <p>
          <a href="/pilot" target="_blank" rel="noreferrer" className="link">
            {words('Run a practice shift with an owner')}
          </a>
        </p>
        <a href="/device-check" target="_blank" rel="noreferrer" className="link">
          {words('Run a device check')}
        </a>
        {!d || l.error ? (
          <LoadState {...l} />
        ) : (
          <div className="stack smallgap">
            <p>
              {words('Database connected · Checked at')} {clock(d.checked)}
            </p>
            <Doctor health={d} />
            <Updates uid={uid} warning={d.warning} saved={d.saved} />
            <RecoveryPlan />
            <section className="panel stack smallgap">
              <h3>{words('Daily email summary')}</h3>
              <small>
                {words(
                  'Yesterday’s totals go to your verified owner email after midnight. No customer details.',
                )}
              </small>
              {!d.email && (
                <small>
                  {words('Delivery is off. Check the email sender and maintenance schedule.')}
                </small>
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={Boolean(d.summary)}
                  disabled={retry.busy || !d.supportsSummary}
                  onChange={(e) => {
                    const enabled = e.target.checked
                    void retry.run(async () => {
                      await api('daily-digest', { enabled })
                      await l.refresh()
                    })
                  }}
                />
                {words('Send my daily summary')}
              </label>
            </section>
            <Cleanup />
            <h3>{words('Server errors · Last 7 days')}</h3>
            {!d.incidents.length ? (
              <p>{words('No errors recorded.')}</p>
            ) : (
              d.incidents.map((i) => (
                <p key={i.area}>
                  {i.area} · {i.hits} {words('failed · Last seen')} {new Date(i.latest).toLocaleString()}
                </p>
              ))
            )}
            <small>
              {words(
                'Database outages can prevent logging. Check your host if the site is unreachable.',
              )}
            </small>
            <h3>{words('Notification delivery')}</h3>
            <p>
              {words('Email reminders ·')} {d.email ? 'Configured' : 'Off or missing settings'}
            </p>
            <p>
              {words('Device reminders ·')} {d.push ? 'Configured' : 'Off or missing settings'}
            </p>
            <p>
              {words('Upcoming visits with failed email reminders ·')} {d.failed}
            </p>
            {d.failed > 0 && (
              <p>
                {words(
                  'Only confirmed visits due within 24 hours can be retried. Showing up to ten, earliest first.',
                )}
              </p>
            )}
            {retry.feedback}
            {d.due.map((r) => (
              <div key={r.id} className="row flex-wrap">
                <span>
                  {r.title} · {dateLabel(r.starts_at)} {clock(r.starts_at)} · {r.attempts}{' '}
                  {words('attempts')}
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
                    {words('Retry failed email')}
                  </button>
                )}
              </div>
            ))}
            <h3>{words('Backups')}</h3>
            <p>
              {words('Last recorded snapshot ·')}{' '}
              {d.saved ? dateLabel(d.saved, true) + ' ' + clock(d.saved) : 'No report yet'}
            </p>
            {d.warning && (
              <div role="status" className="alert">
                {d.warning}
              </div>
            )}
            <small>
              {words('Tracks LibreBarber snapshots only. Check provider backups separately.')}
            </small>
            <small>
              {words('Configuration alone does not confirm delivery. Test with a consenting account.')}
            </small>
            <button className="btn small secondary" onClick={() => void l.refresh()}>
              {words('Check again')}
            </button>
          </div>
        )}
      </details>
    </>
  )
}
function Cleanup() {
  const words = useWords()

  const a = useAction()
  const [preview, set] = useState<{
    holds: number
    sessions: number
    notifications: number
    errors: number
  }>()
  return (
    <details>
      <summary>{words('Clean up temporary records')}</summary>
      <p>
        {words(
          'Expire overdue holds and sessions. Clear expired rate limits and old error and device delivery logs after 30 days. All visits, payments and receipts stay on file.',
        )}
      </p>
      {preview && (
        <p>
          {preview.holds} {words('holds ·')} {preview.sessions} {words('sessions ·')}{' '}
          {preview.notifications} {words('device logs ·')} {preview.errors} {words('error totals')}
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
          {words('Cancel')}
        </button>
      )}
    </details>
  )
}
