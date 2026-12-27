'use client'
import { useState } from 'react'
import type { Report } from '@/lib/finance'
import { money } from '@/lib/model'
import { useLoad, LoadState } from './ui'
export default function Finance({ today }: { today: string }) {
  const [day, setDay] = useState(today)
  const [period, setPeriod] = useState('day')
  const l = useLoad<Report>('finance', { day, period })
  return (
    <div className="reports">
      <header className="tools">
        <div>
          <div className="eyebrow">Owner · Business</div>
          <h1>Reports</h1>
        </div>
        <div className="tools">
          <label>
            Period
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="day">Day</option>
              <option value="week">Week · Mon–Sun</option>
              <option value="month">Month</option>
            </select>
          </label>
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
      {l.data ? <Summary key={day + period} r={l.data} /> : <LoadState {...l} />}
    </div>
  )
}
function Ranking({
  title,
  rows,
  currency,
}: {
  title: string
  rows: Report['barbers']
  currency: string
}) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {!rows.length && <p>Complete a visit to see results.</p>}
      {rows.map((v) => (
        <div key={v.id} className="metric">
          <span>
            {v.label} · {v.count} {v.count === 1 ? 'cut' : 'cuts'}
          </span>
          <b>{money(v.sales, currency)}</b>
        </div>
      ))}
    </section>
  )
}
function Summary({ r }: { r: Report }) {
  const cash = (n: number) => money(n, r.currency)
  return (
    <>
      <p>
        {r.start}
        {r.start !== r.end ? ' to ' + r.end : ''} · {r.zone} · Completed cuts by appointment date. Sales
        include deposits.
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
      <div className="tiles">
        {r.days.length > 1 && (
          <section className="panel">
            <h2>Sales by day</h2>
            {r.days.map((d) => (
              <div className="metric" key={d.day}>
                <span>{d.day}</span>
                <b>{cash(d.sales)}</b>
              </div>
            ))}
          </section>
        )}
        <Ranking title="Barber performance" rows={r.barbers} currency={r.currency} />
        <section className="panel">
          <h2>Returning customers</h2>
          <div className="metric">
            <span>
              {r.retention.returning} of {r.retention.linked} accounts
            </span>
            <b>
              {r.retention.linked
                ? Math.round((100 * r.retention.returning) / r.retention.linked) + '%'
                : 'No linked visits'}
            </b>
          </div>
          <p>
            Customers with a completed visit before this period. Excludes {r.retention.guests} guest
            visits.
          </p>
        </section>
        <Ranking title="Busiest hours" rows={r.hours} currency={r.currency} />
        <Ranking title="Popular haircuts" rows={r.services} currency={r.currency} />
        <section className="panel">
          <h2>Missed appointments</h2>
          {r.losses.map((x) => (
            <div key={x.state} className="metric">
              <span>
                {x.state === 'cancelled' ? 'Cancelled' : 'No-show'} · {x.count}
              </span>
              <b>{cash(x.value)}</b>
            </div>
          ))}
          <p>Listed service value only. Excluded from sales.</p>
        </section>
      </div>
    </>
  )
}
