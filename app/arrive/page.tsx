'use client'
import { useState } from 'react'
import { useDevice } from '@/components/lobby'
import { api, useLoad, useAction, LoadState } from '@/components/ui'
import { clock } from '@/lib/model'
import '../lobby.css'
export default function Arrival() {
  const code = useDevice('arrival')
  const [number, set] = useState('')
  const a = useAction()
  const l = useLoad<{
    available: { id: string; title: string; starts_at: string; attendance: string }[]
  }>('arrival', { code }, 0, !!code && !number)
  return (
    <main className="lobby" id="main">
      <h1>Check in</h1>
      {number ? (
        <div role="status">
          <p>You’re checked in. Watch for ticket</p>
          <strong className="lobby-number">{number}</strong>
        </div>
      ) : !code ? (
        <p>Scan the code on the lobby display.</p>
      ) : !l.data || l.error ? (
        <LoadState {...l} />
      ) : !l.data.available.length ? (
        <p>
          No matching visit within an hour. Open your private booking link or sign in, then scan again.
          Staff can also check you in.
        </p>
      ) : (
        l.data.available.map((v) => (
          <button
            className="btn"
            disabled={a.busy}
            key={v.id}
            onClick={() =>
              a.run(async () =>
                set((await api<{ number: string }>('arrival', { code, id: v.id })).number),
              )
            }
          >
            {v.attendance === 'scheduled' ? 'Check in' : 'Show ticket'} · {v.title} ·{' '}
            {clock(v.starts_at)}
          </button>
        ))
      )}
      {a.feedback}
      <a className="link" href="/account">
        My bookings
      </a>
    </main>
  )
}
