import { useWords } from '@/components/words'
import { useState } from 'react'
import { api, useAction, useLoad, LoadState } from './ui'
import type { sessions } from '@/lib/sessions'
export function Access() {
  const words = useWords()

  const [open, set] = useState(false)
  const l = useLoad<Awaited<ReturnType<typeof sessions>>>('sessions', {}, 0, open)
  const a = useAction()
  return (
    <details className="panel" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>{words('Account security')}</summary>
      {open && (
        <div className="stack">
          <Authenticator />
          <h3>{words('Signed in devices')}</h3>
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
                  <span>{words('This device')}</span>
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
                    {words('Sign out device')}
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
function Authenticator() {
  const words = useWords()

  const state = useLoad<{ enabled: boolean }>('factor', { mode: 'status' })
  const a = useAction()
  const [setup, set] = useState<{ seed: string; proof: string; expires: number }>()
  const [key, save] = useState('')
  if (!state.data) return <LoadState {...state} />
  const mode = state.data.enabled ? 'disable' : setup ? 'enable' : 'start'
  return (
    <form
      key={mode}
      className="stack smallgap"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = Object.fromEntries(new FormData(e.currentTarget))
        void a.run(async () => {
          if (mode === 'start') {
            set(await api('factor', { mode, ...fields }))
            return
          }
          const result = await api<{ recovery?: string }>('factor', { mode, ...setup, ...fields })
          save(result.recovery || '')
          set(undefined)
          await state.refresh()
        })
      }}
    >
      <h3>
        {words('Two-step sign-in ·')} {state.data.enabled ? 'On' : 'Off'}
      </h3>
      {key && (
        <div className="info stack" role="status">
          <strong>{words('Save your recovery key privately now')}</strong>
          <code className="break-all">{key}</code>
          <p>{words('Use this once if you lose your phone. Other devices have been signed out.')}</p>
          <button className="link" type="button" onClick={() => save('')}>
            {words('I saved my key')}
          </button>
        </div>
      )}
      {setup && (
        <>
          <p>
            {words(
              'In your authenticator app, add a time-based account called LibreBarber. Enter this private setup key.',
            )}
          </p>
          <code className="break-all">{setup.seed}</code>
        </>
      )}
      {mode === 'start' ? (
        <label>
          {words('Current password')}
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      ) : (
        <label>
          {words('Fresh authenticator code')}
          <input name="code" autoComplete="one-time-code" required />
        </label>
      )}
      {a.feedback}
      <button className="btn secondary small" disabled={a.busy}>
        {mode === 'start'
          ? 'Set up authenticator'
          : mode === 'enable'
            ? 'Enable two-step sign-in'
            : 'Turn off two-step sign-in'}
      </button>
      {setup && (
        <button className="link" type="button" onClick={() => set(undefined)}>
          {words('Cancel setup')}
        </button>
      )}
    </form>
  )
}
