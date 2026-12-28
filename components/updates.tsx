import { useEffect, useState } from 'react'
import { useWords } from './words'
import { api } from './ui'
import type { checkRelease } from '@/lib/updates'
import info from '@/lib/release-info.json'

type Result = Awaited<ReturnType<typeof checkRelease>> | { status: 'demo' }
type Release = Extract<Result, { status: 'available' }>
type Props = { uid: string; warning: string; saved: string | null }
const repo = 'https://github.com/LibreSuiteX/LibreBarber'
const guide = repo + '/blob/main/docs/updates.md'
const build = 'v' + info.version
const messages = {
  demo: 'Release checks are off in the local demo.',
  none: 'No public release found.',
  current: 'No newer stable version found.',
  offline: 'Update check unavailable.',
}
function plan(data: Release) {
  return [
    'LibreBarber · ' + build + (info.stable ? '' : ' development') + ' → ' + data.tag,
    repo + '/releases/tag/' + data.tag,
    'Target commit ' + data.target,
    'New database files since this build',
    ...(data.pending?.length ? data.pending : ['None']),
    'Pause writes. Verify a private restore of the database, sign-in accounts and files. Save the previous deploy, environment settings and custom code.',
    'Review changes in a separate copy. Merge local edits there. Use the original migration method and check actual database history. Never run fresh setup SQL.',
    'Test sign-in, branding, prices, existing appointments and a booking on the copy. Keep the same live database, storage and settings. Publish only after owner approval.',
    'If checks fail, keep writes paused. Roll back code only with a compatible database. Reconcile newer records before switching to a restored copy.',
    guide,
  ].join('\n\n')
}

export function Updates({ uid, warning, saved }: Props) {
  const w = useWords()
  const key = 'librebarber:update:' + uid
  const [verify, setVerify] = useState(() => {
    try {
      return info.stable && localStorage.getItem(key) === info.version
    } catch {
      return false
    }
  })
  const [data, setData] = useState<Result>()
  const [attempt, retry] = useState(0)
  const [step, go] = useState<'start' | 'backup' | 'choice' | 'helper' | 'publish'>('start')
  const [confirmed, confirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, notify] = useState('')
  useEffect(() => {
    const c = new AbortController()
    api<Result>('updates', { refresh: attempt > 0 }, c.signal)
      .then((result) => {
        if (!c.signal.aborted) setData(result)
      })
      .catch(() => {
        if (!c.signal.aborted) setData({ status: 'offline' })
      })
    return () => c.abort()
  }, [attempt])
  function reset() {
    confirm(false)
    go('start')
    notify('')
    try {
      localStorage.removeItem(key)
    } catch {
      /* Optional reminder only. */
    }
  }
  async function proceed(release: Release) {
    setBusy(true)
    try {
      const latest = await api<Result>('updates', { refresh: true })
      setData(latest)
      if (
        latest.status !== 'available' ||
        !latest.pending ||
        !latest.target ||
        latest.tag !== release.tag ||
        latest.target !== release.target
      ) {
        reset()
        notify(w('Check the release again before continuing.'))
        return
      }
      try {
        localStorage.setItem(key, latest.tag.replace(/^v/, ''))
      } catch {
        notify(w('After updating, check your shop manually on this device.'))
      }
      go(latest.onMain && !latest.pending.length ? 'choice' : 'helper')
    } catch {
      reset()
      setData({ status: 'offline' })
    } finally {
      setBusy(false)
    }
  }
  const available = data?.status === 'available' ? data : null
  return (
    <section className="panel stack smallgap [overflow-wrap:anywhere]" aria-label={w('Update manager')}>
      <h3>{w('Update manager')}</h3>
      <small>
        LibreBarber {build}
        {!info.stable && ' · ' + w('Development build')}
      </small>
      <p role="status">
        {!data
          ? w('Checking for releases…')
          : data.status === 'available'
            ? w('Update available · ') + data.tag
            : w(messages[data.status])}
      </p>
      {(data?.status === 'none' || data?.status === 'demo' || data?.status === 'current') && (
        <details>
          <summary>{w('How updates work')}</summary>
          <ol className="list-decimal pl-5 space-y-2">
            <li>{w('When a stable version appears here, review the changes.')}</li>
            <li>{w('Test a backup. Save any code edits separately.')}</li>
            <li>{w('Follow the steps for your host. You choose when to publish.')}</li>
          </ol>
        </details>
      )}
      {notice && <p role="alert">{notice}</p>}
      {verify ? (
        <>
          <strong>{w('Check your shop after updating')}</strong>
          <p>
            {w(
              'Sign in again. Check your logo, prices and upcoming bookings. Run Installation doctor above before reopening.',
            )}
          </p>
          <button
            className="btn secondary"
            onClick={() => {
              reset()
              setVerify(false)
            }}
          >
            {w('I checked my shop')}
          </button>
        </>
      ) : (
        <>
          {(data?.status === 'available' || data?.status === 'current') && (
            <details>
              <summary>
                {w('What changed')} · {data.tag}
              </summary>
              <p className="whitespace-pre-line">{data.notes}</p>
              <a
                className="link"
                target="_blank"
                rel="noreferrer"
                href={repo + '/releases/tag/' + data.tag}
              >
                {w('Read release notes')}
              </a>
            </details>
          )}
          {available &&
            (!available.pending || !available.target ? (
              <p className="alert">
                {w('Could not verify the database changes. Keep your current version.')}
              </p>
            ) : (
              <>
                <small>
                  {available.pending.length
                    ? w('New database files') + ' · ' + available.pending.length
                    : w('No new database files in this release.')}
                </small>
                {step === 'start' && (
                  <>
                    <p>
                      {w('You decide when to publish. This guide never changes your site or database.')}
                    </p>
                    <button className="btn" onClick={() => go('backup')}>
                      {w('Plan my update')}
                    </button>
                  </>
                )}
                {step === 'backup' && (
                  <>
                    <strong>{w('First, protect your shop')}</strong>
                    {saved && (
                      <small>
                        {w('Last shop snapshot')} · {new Date(saved).toLocaleString()}
                      </small>
                    )}
                    {warning && <p className="alert">{w(warning)}</p>}
                    <p>
                      {w(
                        'Pause bookings and staff edits. Save the current site version and hosting settings. A shop snapshot alone leaves out sign-in accounts and private files.',
                      )}
                    </p>
                    <a className="link" href={guide + '#backup'} target="_blank" rel="noreferrer">
                      {w('How to back up')}
                    </a>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={confirmed}
                        disabled={busy}
                        onChange={(e) => confirm(e.target.checked)}
                      />
                      {w('I tested a fresh backup including accounts and files.')}
                    </label>
                    <button
                      className="btn"
                      disabled={!confirmed || busy}
                      onClick={() => void proceed(available)}
                    >
                      {busy ? w('Checking for releases…') : w('Continue')}
                    </button>
                  </>
                )}
                {step === 'choice' && (
                  <>
                    <strong>{w('How is your site hosted?')}</strong>
                    <p>
                      {w(
                        'Changes in Shop settings are fine. If anyone edited the code, choose the second option.',
                      )}
                    </p>
                    <button className="btn" onClick={() => go('publish')}>
                      {w('Netlify with an unchanged GitHub fork')}
                    </button>
                    <button className="btn secondary" onClick={() => go('helper')}>
                      {w('Other hosting, custom code or unsure')}
                    </button>
                  </>
                )}
                {step === 'helper' && (
                  <>
                    <strong>{w('Ask your hosting helper')}</strong>
                    <p>
                      {available.pending.length
                        ? w('The database needs a separate upgrade check.')
                        : !available.onMain
                          ? w(
                              'The main branch could not be matched to this release. Do not sync your fork.',
                            )
                          : null}
                    </p>
                    <p>
                      {w(
                        'Keep your current site. Send this plan to whoever manages it. Test on a separate copy first. Never discard changes or run the setup SQL again.',
                      )}
                    </p>
                  </>
                )}
                {step === 'publish' && (
                  <>
                    <strong>{w('Update on Netlify')}</strong>
                    <ol className="list-decimal pl-5 space-y-2">
                      <li>
                        {w(
                          'Open your site in Netlify. In Deploys, select Lock to stop auto publishing. If unavailable, stop here.',
                        )}
                      </li>
                      <li>
                        {w(
                          'In your GitHub fork, choose Sync fork → Update branch. Stop if you see conflicts or a request to discard changes.',
                        )}
                      </li>
                      <li>
                        {w('In Deploys, open the new build. Only continue if the commit matches')}{' '}
                        <code>{available.target}</code>.
                      </li>
                      <li>
                        {w(
                          'Check the build privately. Choose Publish Deploy only when ready. Keep the same database and hosting settings.',
                        )}
                      </li>
                    </ol>
                    <button className="link" onClick={() => go('helper')}>
                      {w('I need help')}
                    </button>
                  </>
                )}
                {(step === 'helper' || step === 'publish') && (
                  <p className="info">
                    {w(
                      'After publishing, reload this page. Check sign-in, bookings, prices and branding before reopening.',
                    )}
                  </p>
                )}
                {(step === 'helper' || step === 'start') && (
                  <a
                    className="link"
                    download={'LibreBarber-' + available.tag + '.txt'}
                    href={'data:text/plain;charset=utf-8,' + encodeURIComponent(plan(available))}
                  >
                    {w('Download update plan')}
                  </a>
                )}
                {step !== 'start' && (
                  <button className="link" disabled={busy} onClick={reset}>
                    {w('Start over')}
                  </button>
                )}
              </>
            ))}
          {data && data.status !== 'demo' && step === 'start' && (
            <button
              className="link"
              onClick={() => {
                notify('')
                setData(undefined)
                retry((x) => x + 1)
              }}
            >
              {w('Check again')}
            </button>
          )}
        </>
      )}
      <a className="link" target="_blank" rel="noreferrer" href={guide}>
        {w('Backup and recovery guide')}
      </a>
    </section>
  )
}
