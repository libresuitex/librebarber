import { repair } from '@/lib/repair'
import { useState } from 'react'
import type { installation } from '@/lib/installation'
import { useLoad, LoadState } from './ui'
export function Doctor() {
  const [open, set] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof installation>>>('installation', {}, 0, open)
  return (
    <details className="panel stack smallgap" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>Installation doctor</summary>
      {open &&
        (!l.data || l.error ? (
          <LoadState {...l} />
        ) : (
          <>
            <p role="status">
              {l.data.demo
                ? 'Demo database connected. Hosted checks are skipped.'
                : l.data.issues.length
                  ? 'Review these settings before opening.'
                  : 'Database, hosting settings, sign-in and private storage checks passed.'}
            </p>
            {l.data.issues.map((issue) => (
              <p className="alert" key={issue}>
                <b>{issue}</b> <span className="block">{repair(issue)}</span>
              </p>
            ))}
            <button className="link" disabled={l.loading} onClick={() => void l.refresh()}>
              Run checks again
            </button>
          </>
        ))}
    </details>
  )
}
