'use client'
import { useWords } from '@/components/words'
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
  const words = useWords()

  const token = useDevice('screen')
  const shop = useBusiness()
  const l = useLoad<Awaited<ReturnType<typeof screen>>>('screen', { token }, 5000, !!token)
  const data = l.data
  const count = data?.tickets.length ?? 0
  const [page, turn] = useState(0)
  useEffect(() => {
    if (count <= 4) return
    const timer = setInterval(() => turn((n) => n + 1), 10000)
    return () => clearInterval(timer)
  }, [count])
  return (
    <main id="main" className="lobby">
      <header className="row flex-wrap">
        <strong>{shop.name}</strong>
        <span>{data && !l.error ? 'Updated ' + clock(data.now) : 'Queue display'}</span>
      </header>
      {!token ? (
        <p>{words('Open the private screen link from Lobby devices.')}</p>
      ) : l.error || !data ? (
        <LoadState {...l} />
      ) : (
        <>
          <div className="display-board">
            <div className="lobby-grid" aria-live="polite">
              {[true, false].map((active) => {
                const list = data.tickets.filter((t) => !!t.chair === active)
                const pages = Math.ceil(list.length / 4)
                const offset = pages > 1 ? page % pages : 0
                return (
                  <section key={String(active)}>
                    <h1>
                      {active ? words('In service') : words('Waiting')} · {list.length}
                    </h1>
                    {!list.length && <p>{active ? 'All chairs clear' : 'No one waiting'}</p>}
                    {pages > 1 && (
                      <p>
                        {words('Page')} {offset + 1} {words('of')} {pages}{' '}
                        {words('· Changes every 10 seconds')}
                      </p>
                    )}
                    {list.slice(offset * 4, offset * 4 + 4).map((t) => (
                      <div className="lobby-line" key={t.number}>
                        <strong>{t.number}</strong>
                        {t.chair && (
                          <span>
                            {words('Chair')} {t.chair}
                          </span>
                        )}
                      </div>
                    ))}
                  </section>
                )
              })}
            </div>
            <ArrivalCode code={data.arrival} />
          </div>
          <p>
            {words(
              'Look for the number on your ticket. Order depends on your barber and appointment time.',
            )}
          </p>
        </>
      )}
    </main>
  )
}

function ArrivalCode({ code }: { code: string }) {
  const words = useWords()

  const [path, set] = useState('')
  useEffect(() => {
    let current = true
    import('@zxing/library')
      .then(({ QRCodeWriter, BarcodeFormat }) => {
        const matrix = new QRCodeWriter().encode(
          location.origin + '/arrive#' + code,
          BarcodeFormat.QR_CODE,
          240,
          240,
          new Map(),
        )
        let d = ''
        for (let y = 0; y < 240; y++)
          for (let x = 0; x < 240;) {
            if (!matrix.get(x, y)) {
              x++
              continue
            }
            const start = x++
            while (x < 240 && matrix.get(x, y)) x++
            d += 'M' + start + ' ' + y + 'h' + (x - start) + 'v1H' + start + 'z'
          }
        if (current) set(d)
      })
      .catch(() => {
        if (current) set('')
      })
    return () => {
      current = false
    }
  }, [code])
  return path ? (
    <div className="arrival-card">
      <svg
        width="240"
        height="240"
        viewBox="0 0 240 240"
        role="img"
        aria-label="Scan to check in"
        style={{ background: 'white' }}
      >
        <path d={path} fill="black" />
      </svg>
      <p>{words('Already booked? Scan here with the phone you used to book.')}</p>
    </div>
  ) : (
    <p>{words('Ask at the desk to check in.')}</p>
  )
}
