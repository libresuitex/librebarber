import { useWords } from '@/components/words'
import { useState } from 'react'
import { api, useAction } from './ui'
export function Devices() {
  const words = useWords()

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
      <summary>{words('Lobby devices')}</summary>
      <div className="stack smallgap">
        <p>
          {words(
            'Open each private link on a dedicated device in a signed out browser. Links last 12 hours. Creating another link disconnects the previous device of that type.',
          )}
        </p>
        {['screen', 'kiosk'].map((mode) => (
          <div key={mode} className="row flex-wrap">
            <button className="btn small" disabled={a.busy} onClick={() => change(mode)}>
              {words('Create')} {mode} link
            </button>
            <button className="link" disabled={a.busy} onClick={() => change(mode, true)}>
              {words('Stop')} {mode}
            </button>
          </div>
        ))}
        {link && (
          <>
            <label>
              {words('Private device link')}
              <input readOnly value={link} onFocus={(e) => e.target.select()} />
            </label>
            <button
              className="link"
              onClick={() => a.run(() => navigator.clipboard.writeText(link), 'Copied.')}
            >
              {words('Copy link')}
            </button>
          </>
        )}
        {a.feedback}
      </div>
    </details>
  )
}
