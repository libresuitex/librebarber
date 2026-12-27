import { useWords } from '@/components/words'
import { useState } from 'react'
import { api, useAction, useLoad, LoadState } from './ui'
type Request = {
  id: string
  kind: string
  name?: string
  phone?: string
  requester?: string
  created: string
  reviewed?: string
}
export function Privacy({ owner = false }: { owner?: boolean }) {
  const words = useWords()

  const [open, set] = useState(false)
  const [choice, choose] = useState('')
  const l = useLoad<Request[]>('privacy', { owner }, 0, open)
  const a = useAction()
  const submit = (body: object) =>
    a.run(
      async () => {
        await api('privacy', { ...body, owner })
        choose('')
        await l.refresh()
      },
      owner ? 'Review recorded.' : 'Request sent to the shop owner.',
    )
  return (
    <details className="panel" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>{owner ? 'Privacy requests' : 'My data and privacy'}</summary>
      <div className="stack smallgap">
        {owner ? (
          <p>
            {words(
              'Verify the customer’s identity. Handle the request privately, including the sign-in account and any records you must keep. Mark it handled only after replying.',
            )}
          </p>
        ) : (
          <>
            <p>
              {words(
                'Ask the shop for your data or account deletion. The owner will review your request. Booking and payment records may need to be kept.',
              )}
            </p>
            <label>
              {words('Request')}
              <select value={choice} onChange={(e) => choose(e.target.value)}>
                <option value="">{words('Choose a request')}</option>
                <option value="copy">{words('Copy of my data')}</option>
                <option value="delete">{words('Account deletion')}</option>
              </select>
            </label>
            <button
              className="btn secondary"
              disabled={!choice || a.busy || l.data?.some((r) => r.kind === choice && !r.reviewed)}
              onClick={() => submit({ kind: choice })}
            >
              {words('Send to owner')}
            </button>
          </>
        )}
        {a.feedback}
        {l.error || !l.data ? (
          <LoadState {...l} />
        ) : !l.data.length ? (
          <p>{words('No requests to show.')}</p>
        ) : (
          l.data.map((r) => (
            <div key={r.id} className="stack smallgap">
              <strong>
                {r.kind === 'copy' ? 'Data copy' : words('Account deletion')} ·{' '}
                {new Date(r.created).toLocaleDateString()}
              </strong>
              {owner ? (
                <>
                  <span className="break-all">
                    {r.name} {r.phone} · Account {r.requester}
                  </span>
                  {choice === r.id ? (
                    <div className="row flex-wrap">
                      <button
                        className="btn small"
                        disabled={a.busy}
                        onClick={() => submit({ complete: r.id })}
                      >
                        {words('Confirm handled')}
                      </button>
                      <button className="link" onClick={() => choose('')}>
                        {words('Cancel')}
                      </button>
                    </div>
                  ) : (
                    <button className="link" onClick={() => choose(r.id)}>
                      {words('Mark handled')}
                    </button>
                  )}
                </>
              ) : (
                <span>{r.reviewed ? 'Handled' : 'Awaiting review'}</span>
              )}
            </div>
          ))
        )}
      </div>
    </details>
  )
}
