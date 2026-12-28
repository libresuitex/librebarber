'use client'
import { useWords } from '@/components/words'
import { useState } from 'react'
import type { Report } from '@/lib/finance'
import { money } from '@/lib/model'
import { api, useAction, useLoad, LoadState } from './ui'
export default function Finance({ today }: { today: string }) {
  const [day, setDay] = useState(today)
  const [period, setPeriod] = useState('day')
  return <ReportView key={period + day} {...{ day, period, setDay, setPeriod }} />
}
function ReportView({
  day,
  period,
  setDay,
  setPeriod,
}: {
  day: string
  period: string
  setDay: (day: string) => void
  setPeriod: (p: string) => void
}) {
  const words = useWords()

  const l = useLoad<Report>('finance', { day, period })
  return (
    <div className="reports">
      <header className="tools">
        <div>
          <div className="eyebrow">{words('Owner · Business')}</div>
          <h1>{words('Reports')}</h1>
        </div>
        <div className="tools">
          <label>
            {words('Period')}
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="day">{words('Day')}</option>
              <option value="week">{words('Week · Mon–Sun')}</option>
              <option value="month">{words('Month')}</option>
            </select>
          </label>
          <label>
            {words('Report date')}
            <input
              type="date"
              value={day}
              onChange={(e) => {
                if (e.target.value) setDay(e.target.value)
              }}
            />
          </label>
          <button className="btn secondary small" onClick={() => void l.refresh()}>
            {words('Refresh')}
          </button>
        </div>
      </header>
      {l.data && !l.error ? <Summary r={l.data} refresh={l.refresh} /> : <LoadState {...l} />}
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
  const words = useWords()

  return (
    <section className="panel">
      <h2>{words(title)}</h2>
      {!rows.length && <p>{words('Complete a visit to see results.')}</p>}
      {rows.map((v) => (
        <div key={v.id} className="metric">
          <span>
            {v.label} · {v.count} {v.count === 1 ? words('cut') : words('cuts')}
          </span>
          <b>{money(v.sales, currency)}</b>
        </div>
      ))}
    </section>
  )
}
function Summary({ r, refresh }: { r: Report; refresh: () => Promise<void> }) {
  const words = useWords()

  const action = useAction()
  const daily = r.start === r.end
  const missing = r.commissions.reduce((n, b) => n + b.missing, 0)
  const due = r.commissions.reduce((n, b) => n + b.due, 0)
  function save(value: object, revision?: string) {
    return action.run(async () => {
      await api('finance-record', {
        day: r.start,
        currency: r.currency,
        value,
        revision: revision ?? null,
      })
      await refresh()
    }, 'Saved.')
  }
  function entry(label: string, kind: string, initial?: number, revision?: string, extra: object = {}) {
    return (
      <form
        className="tools"
        key={revision ?? label}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          void save({ kind, ...extra, amount: Math.round(Number(data.get('amount')) * 100) }, revision)
        }}
      >
        <label>
          {kind === 'rate' ? label : words(label)}
          <input
            type="number"
            required
            min={kind === 'gcash' ? -10000000 : 0}
            step="0.01"
            max={kind === 'rate' ? 100 : 10000000}
            name="amount"
            defaultValue={initial === undefined ? '' : initial / 100}
          />
        </label>
        <button aria-label={'Save ' + label} className="btn secondary small" disabled={action.busy}>
          {words('Save')}
        </button>
      </form>
    )
  }
  const cash = (n: number) => money(n, r.currency)
  return (
    <>
      <p>
        {r.start}
        {r.start !== r.end ? ' to ' + r.end : ''} · {r.zone}{' '}
        {words('· Completed cuts by appointment date. Sales include deposits.')}
      </p>
      <details className="panel stack smallgap">
        <summary>{words('Payments to review')}</summary>
        <p>
          {words('Marked unpaid')} · {cash(r.outstanding)}
        </p>
        <p>
          {words('No payment method recorded')} · {cash(r.unrecorded)}
        </p>
        <p>
          {words('Missed appointments')} · {r.losses.find((x) => x.state === 'no-show')?.count ?? 0}
        </p>
        <p>
          {words('Discounts of 25% or more')} · {r.register.largeDiscounts} ·{' '}
          {cash(r.register.largeDiscountAmount)}
        </p>
        <small>
          {words('Review receipts and deposits before following up. These flags are not a loss total.')}
        </small>
      </details>
      <details className="panel stack smallgap">
        <summary>{words('Customer retention · last 28 full days')}</summary>
        <p>
          {words('Active accounts')} · {r.loyalty.current} · {words('Previous 28 days')} ·{' '}
          {r.loyalty.prior}
        </p>
        <p>
          {words('Returned from previous period')} · {r.loyalty.retained}{' '}
          {r.loyalty.rate === null ? '' : '(' + r.loyalty.rate + '%)'}
        </p>
        <p>
          {words('Returned less often')} · {r.loyalty.declining}
        </p>
        <p>
          {words('Did not return')} · {r.loyalty.prior - r.loyalty.retained}
        </p>
        <small>{words('Completed visits on linked accounts only. Guest visits are excluded.')}</small>
      </details>
      <details className="panel stack smallgap">
        <summary>{words('Compare with previous period')}</summary>
        <small>
          {r.previous.start} – {r.previous.end} ·{' '}
          {words('Full previous period. The selected period may still be in progress.')}
        </small>
        <p>
          {words('Net sales')} · {cash(r.previous.net)} → {cash(r.net)} ({cash(r.net - r.previous.net)})
        </p>
        <p>
          {words('Completed cuts')} · {r.previous.count} → {r.count}
        </p>
      </details>
      <details className="panel stack smallgap">
        <summary>
          {words('Upcoming service revenue')} · {r.forecast.start} – {r.forecast.end}
        </summary>
        <p>
          {words('Confirmed online appointments')} · {r.forecast.booked} · {cash(r.forecast.value)}
        </p>
        {r.forecast.estimate === null ? (
          <p>{words('Estimates need ten outcomes in the last eight weeks.')}</p>
        ) : (
          <>
            <p>
              <strong>
                {words('Estimated service value')} · {cash(r.forecast.estimate)}
              </strong>
            </p>
            <p>
              {r.forecast.completed} / {r.forecast.sample}{' '}
              {words(
                'online appointments completed in the last eight weeks. We apply that share to confirmed prices.',
              )}
            </p>
          </>
        )}
        <small>
          {words(
            'Before discounts and refunds. Excludes walk-ins, retail and tips. Deposits are already part of the price.',
          )}
        </small>
      </details>
      {daily && <h2>{words('Day in review')}</h2>}
      <section className="figures">
        <div>
          <small>{words('Net sales')}</small>
          <strong>{cash(r.net)}</strong>
        </div>
        <div>
          <small>{words('Completed')}</small>
          <strong>{r.count}</strong>
        </div>
        <div>
          <small>{words('Average booked cut')}</small>
          <strong>{cash(r.count ? Math.round(r.sales / r.count) : 0)}</strong>
        </div>
        <div>
          <small>{words('Deposits applied')}</small>
          <strong>{cash(r.deposits)}</strong>
        </div>
        {daily && (
          <>
            <div>
              <small>{words('Recorded expenses')}</small>
              <strong>{cash(r.spend)}</strong>
            </div>
            <div>
              <small>{words('Estimated commissions')}</small>
              <strong>{cash(due)}</strong>
              {missing > 0 && (
                <small>
                  {missing} {words('cuts without a rate')}
                </small>
              )}
            </div>
            <div>
              <small>{words('Stock movements')}</small>
              <strong>{r.movements?.events ?? '—'}</strong>
              <small>
                {r.movements ? r.movements.items + ' items affected' : words('Inventory unavailable')}
              </small>
            </div>
            <div>
              <small>{words('Most booked completed service')}</small>
              <strong>{r.services[0]?.label ?? '—'}</strong>
              {r.services[0] && (
                <small>
                  {r.services[0].count} {words('completed')}
                </small>
              )}
            </div>
          </>
        )}
      </section>
      <div className="tools">
        {(['pdf', 'xlsx'] as const).map((format) => (
          <button
            className="btn secondary small"
            key={format}
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                const { downloadReport } = await import('@/lib/finance-export')
                await downloadReport(r, format, words)
              })
            }
          >
            {format === 'pdf' ? words('Download PDF') : words('Download Excel')}
          </button>
        ))}
      </div>
      <div className="report-feedback">{action.feedback}</div>
      <div className="tiles">
        <section className="panel stack">
          <h2>
            {words('Register ·')} {r.register.transactions} {words('sales')}
          </h2>
          <div className="metric">
            {words('Booked cuts')}
            <b>{cash(r.sales)}</b>
          </div>
          <div className="metric">
            {words('Extra services')}
            <b>{cash(r.register.extras)}</b>
          </div>
          <div className="metric">
            {words('Products')}
            <b>{cash(r.register.products)}</b>
          </div>
          <details>
            <summary>{words('Tracked product margin')}</summary>
            <div className="metric">
              {words('Net retail revenue')}
              <b>{cash(r.register.trackedRevenue)}</b>
            </div>
            <div className="metric">
              {words('Cost of goods sold')}
              <b>{cash(r.register.productCost)}</b>
            </div>
            <div className="metric">
              {words('Gross profit')}
              <b>
                {cash(r.register.productProfit)}{' '}
                {r.register.trackedRevenue > 0 &&
                  ' · ' +
                    ((100 * r.register.productProfit) / r.register.trackedRevenue).toFixed(1) +
                    '%'}
              </b>
            </div>
            <p>{words('Only products tracked at checkout. Includes line discounts and refunds.')}</p>
          </details>
          <div className="metric">
            {words('Discounts')}
            <b>−{cash(r.register.discounts)}</b>
          </div>
          <div className="metric">
            {words('Counter refunds excluding tips')}
            <b>−{cash(r.register.refunds)}</b>
          </div>
          <div className="metric">
            {words('Tips outside sales')}
            <b>{cash(r.register.tips)}</b>
          </div>
          {r.register.barbers.map((x, i) => (
            <div className="pos-row" key={i}>
              {x.name} · {cash(x.amount)}
            </div>
          ))}
          <p>
            {words(
              'Register changes use the transaction date. Booked cuts and commission estimates use the original appointment date and price.',
            )}
          </p>
        </section>
        {r.days.length > 1 && (
          <section className="panel">
            <h2>{words('Sales by day')}</h2>
            {r.days.map((d) => (
              <div className="metric" key={d.day}>
                <span>{d.day}</span>
                <b>{cash(d.sales)}</b>
              </div>
            ))}
          </section>
        )}
        <section className="panel stack smallgap">
          <h2>{words('Barber performance')}</h2>
          {!r.barbers.length && <p>{words('Complete a visit to see results.')}</p>}
          {r.commissions.map((row) => {
            const stats = r.performance.find((item) => item.id === row.id)
            return (
              <details key={row.id}>
                <summary>
                  {row.label} · {row.count} {words('cuts')} · {cash(row.sales)}
                </summary>
                <dl className="stack smallgap">
                  <div>
                    <dt>{words('Average time on recorded cuts')}</dt>
                    <dd>
                      {stats?.minutes == null
                        ? '—'
                        : stats.minutes + ' min · ' + stats.timed + ' ' + words('cuts')}
                    </dd>
                  </div>
                  <div>
                    <dt>{words('Returning to this barber · linked customers')}</dt>
                    <dd>{stats?.linked ? stats.returning + ' / ' + stats.linked : '—'}</dd>
                  </div>
                  <div>
                    <dt>{words('Customer rating')}</dt>
                    <dd>
                      {stats?.stars == null
                        ? words('At least three ratings needed')
                        : stats.stars.toFixed(1) + ' / 5 · ' + stats.ratings + ' ' + words('ratings')}
                    </dd>
                  </div>
                  <div>
                    <dt>{words('Estimated commissions')}</dt>
                    <dd>
                      {cash(row.due)}
                      {row.missing > 0 && (
                        <>
                          {' '}
                          · {row.missing} {words('cuts without a rate')}
                        </>
                      )}
                    </dd>
                  </div>
                </dl>
              </details>
            )
          })}
        </section>
        <section className="panel">
          <h2>{words('Returning customers')}</h2>
          <div className="metric">
            <span>
              {r.retention.returning} {words('of')} {r.retention.linked} {words('accounts')}
            </span>
            <b>
              {r.retention.linked
                ? Math.round((100 * r.retention.returning) / r.retention.linked) + '%'
                : 'No linked visits'}
            </b>
          </div>
          <p>
            {words('Customers with a completed visit before this period. Excludes')} {r.retention.guests}{' '}
            {words('guest visits.')}
          </p>
        </section>
        <Ranking title="Busiest hours" rows={r.hours} currency={r.currency} />
        <Ranking title="Popular haircuts" rows={r.services} currency={r.currency} />
        <section className="panel">
          <h2>{words('Missed appointments')}</h2>
          {r.losses.map((x) => (
            <div key={x.state} className="metric">
              <span>
                {x.state === 'cancelled' ? words('Cancelled') : 'No-show'} · {x.count}
              </span>
              <b>{cash(x.value)}</b>
            </div>
          ))}
          <p>{words('Listed service value only. Excluded from sales.')}</p>
        </section>
        <section className="panel stack">
          <h2>{words('Commissions')}</h2>
          <p>
            {words(
              'Set a percentage for each day. Rounded per completed cut on full price. Estimates only.',
            )}
          </p>
          {!r.commissions.length && <p>{words('No completed visits.')}</p>}
          {r.commissions.map((row) => (
            <div key={row.id}>
              <div className="metric">
                <b>{row.label}</b>
                <span>
                  {cash(row.due)}
                  {row.missing ? ' · ' + row.missing + ' unrated' : ''}
                </span>
              </div>
              {daily &&
                entry(row.label + ' rate (%)', 'rate', row.rate, row.revision, { barber: row.id })}
            </div>
          ))}
        </section>
        <section className="panel stack">
          <h2>
            {words('Expenses ·')} {cash(r.spend)}
          </h2>
          {daily && (
            <p>{words('Save each category’s total for this day. Saving again replaces the amount.')}</p>
          )}
          {r.expenses.map((x) =>
            daily ? (
              entry(x.category, 'expense', x.revision ? x.total : undefined, x.revision, {
                category: x.category,
              })
            ) : (
              <div key={words(x.category)} className="metric">
                {words(x.category)}
                <b>{cash(x.total)}</b>
              </div>
            ),
          )}
          <p>
            {words('Sales less expenses, before commissions ·')} {cash(r.net - r.spend)}
          </p>
        </section>

        <section className="panel stack">
          <h2>{words('After deposits')}</h2>
          <p>
            {words('Unpaid ·')} {cash(r.outstanding)} {words('· Unrecorded ·')} {cash(r.unrecorded)}
          </p>
          {daily ? (
            <>
              {r.balances.map((v) => (
                <label key={v.booking}>
                  {v.code} · {cash(v.amount)}
                  <select
                    value={v.method}
                    disabled={action.busy}
                    onChange={(e) =>
                      void save(
                        { kind: 'tender', booking: v.booking, amount: v.amount, method: e.target.value },
                        v.revision,
                      )
                    }
                  >
                    {['Unrecorded', 'Cash', 'GCash', 'Other', 'Unpaid'].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              ))}
              <p>
                {words(
                  'Choose how each remaining balance was paid. This only records the payment method.',
                )}
              </p>
            </>
          ) : (
            <p>{words('Open a day to record payments.')}</p>
          )}
        </section>
        <section className="panel stack">
          <h2>{words('Cash check')}</h2>
          <p>
            {words('Recorded cash ·')} {cash(r.drawer.expected)}
          </p>
          {daily &&
            entry(
              'Cash from cuts, excluding opening float',
              'cash',
              r.drawer.actual ?? undefined,
              r.drawer.revision,
            )}
          <p>
            {r.drawer.difference === null
              ? words('Daily count incomplete')
              : words('Counted') +
                ' ' +
                cash(r.drawer.actual!) +
                ' · ' +
                words('Difference') +
                ' ' +
                cash(r.drawer.difference)}
          </p>
        </section>
        <section className="panel stack">
          <h2>{words('GCash check')}</h2>
          <p>
            {words('Verified deposits')} {cash(r.gcash.verified)} {words('+ counter')}{' '}
            {cash(r.gcash.counter)} {words('− recorded refunds')} {cash(r.gcash.refunded)}
          </p>
          <b>
            {words('Expected ·')} {cash(r.gcash.expected)}
          </b>
          {daily &&
            entry(
              'Wallet receipts less refunds',
              'gcash',
              r.gcash.actual ?? undefined,
              r.gcash.revision,
            )}
          <p>
            {r.gcash.difference === null
              ? words('Daily count incomplete')
              : 'Entered ' +
                cash(r.gcash.actual!) +
                ' · ' +
                words('Difference') +
                ' ' +
                cash(r.gcash.difference)}
          </p>
        </section>
        <section className="panel stack">
          <h2>{words('Sales target')}</h2>
          {r.target.total > 0 ? (
            <>
              <strong>
                {Math.round((100 * r.net) / r.target.total)}
                {words('% of')} {cash(r.target.total)}
              </strong>
              <progress
                aria-label={words('Sales target')}
                max={r.target.total}
                value={Math.max(0, Math.min(r.net, r.target.total))}
              />
              <p>
                {r.net >= r.target.total
                  ? words('Target reached')
                  : cash(r.target.total - r.net) + ' left'}
              </p>
            </>
          ) : (
            <p>{words('No target set.')}</p>
          )}
          {daily ? (
            entry('Daily goal (0 clears)', 'target', r.target.total || undefined, r.target.revision)
          ) : (
            <p>
              {words('All sales compared with goals set for')} {r.target.count} {words('of')}{' '}
              {r.days.length} {words('days.')}
            </p>
          )}
        </section>
      </div>
    </>
  )
}
