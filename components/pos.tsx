'use client'
import { useState } from 'react'
import type { Register } from '@/lib/pos'
import { money } from '@/lib/model'
import { useLoad, LoadState } from './ui'
export default function Pos({ today }: { today: string }) {
  const [day, setDay] = useState(today)
  const l = useLoad<Register>('pos', { day })
  return (
    <div className="register">
      <header className="pos-row">
        <div>
          <div className="eyebrow">Front desk</div>
          <h1>Checkout</h1>
        </div>
        <label>
          Visit date
          <input type="date" value={day} onChange={(e) => setDay(e.target.value || today)} />
        </label>
        <button className="btn secondary small" onClick={() => void l.refresh()}>
          Refresh list
        </button>
      </header>
      {l.data && !l.error && l.data.day === day ? (
        <Counter key={day} d={l.data} refresh={l.refresh} />
      ) : (
        <LoadState {...l} />
      )}
    </div>
  )
}
function Counter({ d }: { d: Register; refresh: () => Promise<void> }) {
  const [id, pick] = useState('')
  const visit = d.visits.find((v) => v.id === id)
  const cash = (n: number) => money(n, d.currency)
  return (
    <div className="pos-grid">
      <section className="panel stack">
        <h2>Completed visits</h2>
        <label>
          Booking
          <select value={visit?.id ?? ''} onChange={(e) => pick(e.target.value)}>
            <option value="">Choose a visit</option>
            {d.visits.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} · {v.assigned} · {v.title}
              </option>
            ))}
          </select>
        </label>
        {!d.visits.length && <p>No visits waiting. Mark a cut completed on the calendar first.</p>}
      </section>
      <section className="panel stack">
        <h2>Current ticket</h2>
        {visit ? (
          <div className="ticket-line">
            {visit.title}
            <b>{cash(visit.price)}</b>
          </div>
        ) : (
          <p>Choose a booking to review the bill.</p>
        )}
      </section>
    </div>
  )
}
