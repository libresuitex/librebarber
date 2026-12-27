import { useState } from 'react'
import { api, useAction } from './ui'
export function Devices() {
  const a = useAction()
  const [link, set] = useState('')
  function change(mode: string, stop = false) {
    void a.run(
      async () => {
        const { token } = await api<{ token: string }>('pair', { mode, stop })
        set(token ? location.origin + '/' + mode + '#' + token : '')
      },
      stop ? 'Device disconnected.' : 'Link ready. Previous link replaced.',
    )
  }
  return (
    <details className="floor-group">
      <summary>Lobby devices</summary>
      <div className="stack smallgap">
        <p>
          Open each private link on a dedicated device in a signed out browser. Links last 12 hours.
          Creating another link disconnects the previous device of that type.
        </p>
        {['screen', 'kiosk'].map((mode) => (
          <div key={mode} className="row flex-wrap">
            <button className="btn small" disabled={a.busy} onClick={() => change(mode)}>
              Create {mode} link
            </button>
            <button className="link" disabled={a.busy} onClick={() => change(mode, true)}>
              Stop {mode}
            </button>
          </div>
        ))}
        {link && (
          <>
            <label>
              Private device link
              <input readOnly value={link} onFocus={(e) => e.target.select()} />
            </label>
            <button
              className="link"
              onClick={() => a.run(() => navigator.clipboard.writeText(link), 'Copied.')}
            >
              Copy link
            </button>
          </>
        )}
        {a.feedback}
      </div>
    </details>
  )
}
