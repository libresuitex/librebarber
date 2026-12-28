'use client'
import { useEffect, useState, useRef } from 'react'
import { api, useLoad, useAction, LoadState } from '@/components/ui'
import { useBusiness } from '@/components/business-context'
import { useDevice } from '@/components/lobby'
import { clock, money } from '@/lib/model'
import '../lobby.css'
type Offer = { id: string; name: string; time: string | null; price: number; duration: number }
type Ticket = { number: string; time: string; zone: string }
export default function Kiosk() {
  const token = useDevice('kiosk'),
    shop = useBusiness(),
    a = useAction()
  const [receipt, show] = useState<Ticket>()
  const [choice, pick] = useState<{ offer: Offer; key: string }>()
  const l = useLoad<{ offers: Offer[]; zone: string; currency: string }>(
    'kiosk',
    { token },
    30000,
    !!token && !choice && !receipt,
  )
  const data = l.data
  const loaded = !!data
  const main = useRef<HTMLElement>(null)
  const [extended, extend] = useState(false)
  useEffect(() => {
    main.current?.querySelector('h1')?.focus()
  }, [choice, receipt, loaded])

  useEffect(() => {
    if ((!receipt && !choice) || a.busy) return
    const timer = setTimeout(
      () => {
        extend(false)
        show(undefined)
        pick(undefined)
      },
      extended ? 120000 : receipt ? 20000 : 60000,
    )
    return () => clearTimeout(timer)
  }, [receipt, choice, a.busy, extended])
  return (
    <main ref={main} className="lobby" id="main">
      <header>{shop.name} · Walk in</header>
      {!token ? (
        <p>Open the private kiosk link from Lobby devices.</p>
      ) : receipt ? (
        <section className="stack" role="status">
          <h1 tabIndex={-1}>Your ticket</h1>
          <strong className="lobby-number">{receipt.number}</strong>
          <p>
            Remember this number. Estimated start at {clock(receipt.time, receipt.zone)}. This screen
            resets in {extended ? 'two minutes' : '20 seconds'}.
          </p>
          <button
            className="btn"
            onClick={() => {
              extend(false)
              show(undefined)
            }}
          >
            Done
          </button>
        </section>
      ) : choice ? (
        <section className="stack">
          <h1 tabIndex={-1}>{choice.offer.name}</h1>
          <p>
            {clock(choice.offer.time!, shop.zone)} · {choice.offer.duration} min ·{' '}
            {money(choice.offer.price, shop.currency)}
          </p>
          <p>Pay at the counter. If the connection drops, retry here before starting again.</p>
          <button
            className="btn"
            disabled={a.busy}
            onClick={() =>
              a.run(async () => {
                const result = await api<Ticket>('kiosk', {
                  token,
                  key: choice.key,
                  service: choice.offer.id,
                  time: choice.offer.time,
                  price: choice.offer.price,
                  duration: choice.offer.duration,
                })
                show(result)
                pick(undefined)
              })
            }
          >
            {a.busy ? 'Joining…' : 'Join the queue'}
          </button>
          {a.feedback}
          <button disabled={a.busy} className="link" onClick={() => pick(undefined)}>
            Start over
          </button>
        </section>
      ) : !data || l.error ? (
        <LoadState {...l} />
      ) : (
        <section className="kiosk-services">
          <h1 tabIndex={-1}>Choose a service</h1>
          {!data.offers.some((o) => o.time) && <p>No openings left today. Please ask at the desk.</p>}
          {data.offers
            .filter((o) => o.time)
            .map((o) => (
              <button
                key={o.id}
                className="lobby-line w-full"
                onClick={() => pick({ offer: o, key: crypto.randomUUID() })}
              >
                <b>{o.name}</b>
                <span>
                  {clock(o.time!, data.zone)} · {o.duration} min · {money(o.price, data.currency)}
                </span>
              </button>
            ))}
          <button className="link" onClick={() => void l.refresh()}>
            Refresh times
          </button>
        </section>
      )}
      {(receipt || choice) && !extended && (
        <button className="link" onClick={() => extend(true)}>
          Give me two minutes
        </button>
      )}
    </main>
  )
}
