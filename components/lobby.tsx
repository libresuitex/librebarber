'use client'
import { useState, useEffect } from 'react'
import { useBusiness } from './business-context'
import { useLoad, LoadState } from './ui'
import type { screen } from '@/lib/lobby'
import { clock } from '@/lib/model'

export function useDevice(mode: string) {
  const [token, set] = useState('')
  useEffect(() => {
    const key = 'device:' + mode
    const link = location.hash.slice(1)
    try {
      set(link || sessionStorage.getItem(key) || '')
      if (link) sessionStorage.setItem(key, link)
    } catch {
      set(link)
    }
    if (link) history.replaceState(null, '', location.pathname)
  }, [mode])
  return token
}
export function Screen() {
  const token = useDevice('screen')
  const shop = useBusiness()
  const l = useLoad<Awaited<ReturnType<typeof screen>>>('screen', { token }, 10000, !!token)
  const data = l.data
  return (
    <main id="main" className="lobby">
      <header className="row flex-wrap">
        <strong>{shop.name}</strong>
        <span>{data && !l.error ? 'Updated ' + clock(data.now) : 'Queue display'}</span>
      </header>
      {!token ? (
        <p>Open the private screen link from Lobby devices.</p>
      ) : l.error || !data ? (
        <LoadState {...l} />
      ) : (
        <>
          <div className="lobby-grid" aria-live="polite">
            {[true, false].map((active) => {
              const list = data.tickets.filter((t) => !!t.chair === active)
              return (
                <section key={String(active)}>
                  <h1>
                    {active ? 'In service' : 'Waiting'} · {list.length}
                  </h1>
                  {!list.length && <p>{active ? 'All chairs clear' : 'No one waiting'}</p>}
                  {list.map((t) => (
                    <div className="lobby-line" key={t.number}>
                      <strong>{t.number}</strong>
                      {t.chair && <span>Chair {t.chair}</span>}
                    </div>
                  ))}
                </section>
              )
            })}
          </div>
          <p>Look for the number on your ticket. Order depends on your barber and appointment time.</p>
        </>
      )}
    </main>
  )
}
