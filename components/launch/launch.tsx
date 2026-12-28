import { useWords } from '@/components/words'
import type { installation } from '@/lib/installation'
import { repair } from '@/lib/repair'
import { useState } from 'react'
import type { StageProps } from './stages'
import { useLoad, useAction, api, LoadState, Feedback } from '../ui'
import type { launch } from '@/lib/launch'
type Report = Awaited<ReturnType<typeof launch>>
export function Launch({ d, proof, move }: StageProps) {
  const words = useWords()

  const l = useLoad<Report>('setup-launch', { proof }, 0, true, true)
  const env = useLoad<Awaited<ReturnType<typeof installation>>>('installation', {}, 0)
  const a = useAction()
  const [deposits, enable] = useState(false)
  const [done, finish] = useState(false)
  const r = l.data
  if (!r) return <LoadState {...l} />
  const complete = r.checks.filter((c) => c.ok).length
  const verified = !!env.data && !env.data.issues.length && !env.error && !env.loading
  const ready = complete === r.checks.length && (r.demo || verified)
  const open = done || r.open
  return (
    <>
      <section className="panel stack smallgap">
        <h2>{words('Launch readiness')}</h2>
        <label htmlFor="launch-progress">
          {words('Shop checks')} · {complete} / {r.checks.length}
        </label>
        <progress id="launch-progress" value={complete} max={r.checks.length} className="w-full" />
        <p role="status">
          {words(
            r.demo
              ? 'Demo only. Live services are not checked.'
              : env.loading
                ? 'Checking hosted services…'
                : verified
                  ? 'Hosted services checked'
                  : 'Check the installation before opening.',
          )}
        </p>
        {!r.demo && (
          <>
            {env.data?.issues.map((issue) => (
              <p key={issue}>
                <strong>{issue}</strong> {repair(issue)}
              </p>
            ))}
            <button
              className="link"
              disabled={l.loading || env.loading}
              onClick={() => {
                void l.refresh()
                void env.refresh()
              }}
            >
              {words('Run checks again')}
            </button>
          </>
        )}
        <small>{words('Verify a real email and your payment arrangements separately.')}</small>
      </section>
      {open ? (
        <div className="panel" role="status">
          <b>{r.demo ? 'The demo is open for practice.' : 'Online reservations are open.'}</b>
          <p>{words('Use Settings to pause bookings or change deposit options.')}</p>
          <a href="/staff/calendar">{words('Go to calendar')}</a>
        </div>
      ) : (
        <p>
          {words(
            'Online booking is paused. Review every item before opening. You can leave and return through Settings.',
          )}
        </p>
      )}
      <Feedback error={l.error} retry={l.refresh} />
      {r.checks
        .filter((c) => !c.ok)
        .slice(0, 1)
        .map((c) => (
          <div key={c.text} className="panel stack">
            <strong>{words('Next step')}</strong>
            <p>{c.hint}</p>
            <button className="btn secondary" onClick={() => move(c.step)}>
              {words('Fix')} {c.text.toLowerCase()}
            </button>
          </div>
        ))}
      <ul className="setup-checks">
        {r.checks.map((c) => (
          <li key={c.text}>
            <span>
              <strong>{c.ok ? '✓ Checked' : words('Review')}</strong> {c.text}
            </span>
            {!c.ok && (
              <button onClick={() => move(c.step)} aria-label={'Review ' + c.text}>
                {words('Review')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {!r.canOpen && (
        <div className="panel stack">
          <b>{words('Hosting approval needed')}</b>
          {r.diagnostics.map((hint) => (
            <p key={hint}>{hint}</p>
          ))}
          {r.configured && (
            <p>
              {words(
                'Bookings are already enabled in Settings. Pause them there before updating the host to avoid opening automatically.',
              )}
            </p>
          )}
          <a
            href="https://libresuitex.github.io/LibreBarber-Docs/#online/6"
            target="_blank"
            rel="noreferrer"
          >
            {words('Find host settings ↗')}
          </a>
        </div>
      )}
      {!open && r.canOpen && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void a.run(async () => {
              const health = await fetch('/health/ready', {
                cache: 'no-store',
                signal: AbortSignal.timeout(9000),
              })
              if (health.status !== 204) throw Error('The installation check failed. Return to step 2.')
              await api('setup-launch', {
                open: true,
                confirmed: true,
                proof,
                deposits,
                approved: deposits,
              })
              finish(true)
            })
          }}
        >
          {r.canDeposit ? (
            <>
              <label className="check">
                <input type="checkbox" checked={deposits} onChange={(e) => enable(e.target.checked)} />
                {words('Also offer')} {r.demo ? 'simulated ' : ''}
                {words('GCash deposits during payment review coverage')}
              </label>
              {deposits && (
                <label className="check">
                  <input required type="checkbox" />
                  {words('I verified')} {d.shop.merchant}{' '}
                  {words('and approve its QR and refund policy.')}
                </label>
              )}
            </>
          ) : (
            <p>
              {words(
                'Payment is at the shop. GCash requires a PHP deposit, a merchant QR, a policy, payment review coverage and permission from your host.',
              )}
            </p>
          )}
          <label className="check">
            <input required type="checkbox" />
            {words(
              'I reviewed the public details, prices, hours and cancellation rules. I am ready to take',
            )}{' '}
            {r.demo ? 'demo ' : 'customer '}
            {words('bookings.')}
          </label>
          {a.feedback}
          <button className="btn" disabled={!ready || a.busy || !!l.error}>
            {a.busy ? 'Checking…' : r.demo ? 'Open demo bookings' : 'Open online bookings'}
          </button>
        </form>
      )}
      {!done && (
        <button className="btn secondary" onClick={() => void l.refresh()}>
          {words('Check again')}
        </button>
      )}
      <a href="/">{words('View my website')}</a>
    </>
  )
}
