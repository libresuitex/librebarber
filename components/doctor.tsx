import { useWords } from '@/components/words'
import { repair } from '@/lib/repair'
import { useState } from 'react'
import type { installation } from '@/lib/installation'
import { useLoad, LoadState } from './ui'
export function Doctor() {
  const words = useWords()

  const [open, set] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof installation>>>('installation', {}, 0, open)
  return (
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
  )
}
