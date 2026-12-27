import { useState } from 'react'
import { api, useAction, useLoad, LoadState } from './ui'
import type { sessions } from '@/lib/sessions'
export function Access() {
  const [open, set] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof sessions>>>('sessions', {}, 0, open)
  const a = useAction()
  return (
    <details className="panel" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>Account security</summary>
      {open && (
        <div className="stack">
          <h3>Signed in devices</h3>
          {l.error || !l.data ? (
            <LoadState {...l} />
          ) : (
            l.data.map((d) => (
              <div className="row flex-wrap" key={d.handle}>
                <div>
                  <strong>{d.device}</strong>
                  <p>{new Date(d.created).toLocaleString()}</p>
                </div>
                {d.current ? (
                  <span>This device</span>
                ) : (
                  <button
                    className="btn small secondary"
                    disabled={a.busy}
                    onClick={() =>
                      a.run(async () => {
                        await api('sessions', { end: d.handle })
                        await l.refresh()
                      }, 'Session ended.')
                    }
                  >
                    Sign out device
                  </button>
                )}
              </div>
            ))
          )}
          {a.feedback}
        </div>
      )}
    </details>
  )
}
