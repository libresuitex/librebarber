import { useWords } from '@/components/words'
import { repair } from '@/lib/repair'
import type { operations } from '@/lib/operations'
import { readiness } from '@/lib/readiness'
import { useState } from 'react'
import type { installation } from '@/lib/installation'
import { useLoad, LoadState } from './ui'
export function Doctor({ health }: { health: Awaited<ReturnType<typeof operations>> }) {
  const words = useWords()

  const [open, set] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof installation>>>('installation', {}, 0, open)
  const report = readiness(health, l.error || l.loading ? undefined : l.data)
  return (
    <>
      <details className="panel">
        <summary>Release readiness · {report.remaining} to review</summary>
        <div className="stack mt-4">
          <p>Open Installation doctor below to check this host. Review each warning before a trial.</p>
          {report.checks.map((c) => (
            <div key={c.name}>
              <b>{c.name}</b>
              <p>{c.issue || 'No warning reported'}</p>
            </div>
          ))}
          <strong>Separate checks still required</strong>
          <p>
            Confirm a private restore, a full shift with an independent owner and tests on physical
            Android and iPhone devices. This screen cannot approve a release.
          </p>
          <a href="/pilot" className="link">
            Review trial worksheets
          </a>
        </div>
      </details>
      <details className="panel stack smallgap" onToggle={(e) => set(e.currentTarget.open)}>
        <summary>{words('Installation doctor')}</summary>
        {open &&
          (!l.data || l.error ? (
            <LoadState {...l} />
          ) : (
            <>
              <p role="status">
                {l.data.demo
                  ? words('Demo database connected. Hosted checks are skipped.')
                  : l.data.issues.length
                    ? words('Review these settings before opening.')
                    : words('Database, hosting settings, sign-in and private storage checks passed.')}
              </p>
              {l.data.issues.map((issue) => (
                <p className="alert" key={issue}>
                  <b>{issue}</b> <span className="block">{repair(issue)}</span>
                </p>
              ))}
              <button className="link" disabled={l.loading} onClick={() => void l.refresh()}>
                {words('Run checks again')}
              </button>
            </>
          ))}
      </details>
    </>
  )
}
