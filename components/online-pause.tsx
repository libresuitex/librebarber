import { useState } from 'react'
import { api, useAction } from './ui'
export function OnlinePause({ paused, refresh }: { paused: boolean; refresh: () => Promise<void> }) {
  const a = useAction()
  const [confirm, set] = useState(false)
  return (
    <details className="panel" open={paused || undefined}>
      <summary>{paused ? 'Online bookings paused' : 'Online booking controls'}</summary>
      <div className="stack smallgap">
        <p>
          Walk-ins and existing visits continue. This stops new website bookings and waitlist entries.
          Lifting the pause keeps your normal booking settings.
        </p>
        {a.feedback}
        {confirm ? (
          <div className="row flex-wrap">
            <button
              className="btn small"
              disabled={a.busy}
              onClick={() =>
                a.run(async () => {
                  await api('online-pause', { pause: !paused })
                  set(false)
                  await refresh()
                })
              }
            >
              Confirm {paused ? 'resume' : 'online pause'}
            </button>
            <button className="link" disabled={a.busy} onClick={() => set(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn small secondary" onClick={() => set(true)}>
            {paused ? 'Lift online pause' : 'Pause online bookings'}
          </button>
        )}
      </div>
    </details>
  )
}
