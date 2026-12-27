'use client'
import { useState } from 'react'
import type { Report } from '@/lib/finance'
import { money } from '@/lib/model'
import { useLoad, LoadState } from './ui'
export default function Finance({ today }: { today: string }) {
  const [day, setDay] = useState(today)
  const l = useLoad<Report>('finance', { day })
  return (
    <div className="reports">
      <header className="tools">
        <div>
          <div className="eyebrow">Owner · Business</div>
          <h1>Reports</h1>
        </div>
        <div className="tools">
          <label>
            Report date
            <input
              type="date"
              value={day}
              onChange={(e) => {
                if (e.target.value) setDay(e.target.value)
              }}
            />
          </label>
          <button className="btn secondary small" onClick={() => void l.refresh()}>
            Refresh
          </button>
        </div>
      </header>
      {l.data ? <Summary key={day} r={l.data} /> : <LoadState {...l} />}
    </div>
  )
}
function Summary({ r }: { r: Report }) {
  const cash = (n: number) => money(n, r.currency)
  return (
    <>
      <p>
        {r.start} · {r.zone} · Completed cuts by appointment date. Sales include deposits.
      </p>
      <section className="figures">
        <div>
          <small>Service sales</small>
          <strong>{cash(r.sales)}</strong>
        </div>
        <div>
          <small>Completed</small>
          <strong>{r.count}</strong>
        </div>
        <div>
          <small>Average sale</small>
          <strong>{cash(r.count ? Math.round(r.sales / r.count) : 0)}</strong>
        </div>
        <div>
          <small>Deposits applied</small>
          <strong>{cash(r.deposits)}</strong>
        </div>
      </section>
      <div className="tiles"></div>
    </>
  )
}
