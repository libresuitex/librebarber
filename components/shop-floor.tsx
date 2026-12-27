import { useWords } from '@/components/words'
import { waitForecast } from '@/lib/wait-forecast'
import { clock, dateLabel, minute, type Dashboard, type FloorVisit } from '@/lib/model'
import { useState } from 'react'
import { api, useAction } from './ui'
import { ServiceTimer } from './service-timer'
import { delayRisks, lateMinutes } from '@/lib/staff-ops'

export function CheckoutLink({ id, day }: { id: string; day: string }) {
  const words = useWords()

  return (
    <a className="btn small" href={'/staff/pos?visit=' + encodeURIComponent(id) + '&day=' + day}>
      {words('Review bill')}
    </a>
  )
}

export function ShopFloor({
  d,
  open,
  refresh,
}: {
  d: Dashboard
  open: (id: string) => void
  refresh: () => Promise<void>
}) {
  const words = useWords()

  const action = useAction()
  const [finished, finish] = useState('')
  const [confirm, setConfirm] = useState('')
  function advance(id: string, status: 'checked-in' | 'in-service' | 'completed') {
    void action.run(async () => {
      await api('attendance', { id, status })
      if (status === 'completed') finish(id)
      setConfirm('')
      await refresh()
    })
  }
  const visits = d.floor || []
  const service = visits.filter((v) => v.attendance === 'in-service')
  const waiting = visits
    .filter((v) => v.attendance === 'checked-in')
    .sort(
      (a, b) => Date.parse(a.checked_in_at || a.starts_at) - Date.parse(b.checked_in_at || b.starts_at),
    )
  const walkIns = waiting.filter((v) => v.source === 'walk-in')
  const estimatedDuration = (v: FloorVisit) =>
    d.durationEstimates?.find(
      (estimate) =>
        estimate.service === v.service && estimate.barber === v.barber && estimate.visits >= 3,
    )?.actual_minutes ?? v.duration
  const { positions, estimatedWait } = waitForecast(
    d.now,
    service,
    waiting,
    d.periods,
    estimatedDuration,
  )
  const next = visits
    .filter((v) => v.attendance === 'scheduled' && Date.parse(v.starts_at) >= d.now)
    .slice(0, 3)
  const arrivals = visits.filter(
    (v) => v.attendance === 'scheduled' && Math.abs(Date.parse(v.starts_at) - d.now) <= 60 * 60000,
  )
  const late = visits.filter((v) => lateMinutes(v.starts_at, v.attendance, d.now) > 0)
  const group = (title: string, rows: FloorVisit[], empty: string) => (
    <div className="floor-group">
      <h3>
        {title} <span>{rows.length}</span>
      </h3>
      {rows.length ? (
        rows.map((v) => (
          <div key={v.id} className="stack smallgap">
            <button className="floor-visit" onClick={() => open(v.id)}>
              <b>{v.name}</b>
              {v.ticket && (
                <span className="caption">
                  {words('Ticket')} {v.ticket}
                </span>
              )}
              <span>
                {clock(v.starts_at)} · {v.assigned || v.title}
              </span>
              {positions.has(v.id) && (
                <span className="caption">
                  {positions.get(v.id) === 1
                    ? 'Next for ' + v.assigned
                    : 'In line · #' + positions.get(v.id)}{' '}
                  · ~{estimatedWait.get(v.id)} {words('min · around')}{' '}
                  {clock(d.now + (estimatedWait.get(v.id) ?? 0) * minute)}
                </span>
              )}
              {v.attendance === 'in-service' && (
                <ServiceTimer
                  started={v.service_started_at}
                  planned={(Date.parse(v.ends_at) - Date.parse(v.starts_at)) / minute}
                />
              )}
            </button>
            {v.attendance === 'checked-in' && (
              <button
                className="btn small secondary"
                disabled={action.busy}
                aria-label={'Start service for ' + v.name}
                onClick={() => advance(v.id, 'in-service')}
              >
                {words('Start service')}
              </button>
            )}
            {v.attendance === 'in-service' &&
              (confirm === v.id ? (
                <div className="row flex-wrap">
                  <button
                    className="btn small"
                    disabled={action.busy}
                    onClick={() => advance(v.id, 'completed')}
                  >
                    {words('Finish')} {v.name}
                    {words('’s visit')}
                  </button>
                  <button className="link" disabled={action.busy} onClick={() => setConfirm('')}>
                    {words('Keep open')}
                  </button>
                </div>
              ) : (
                <button
                  className="btn small secondary"
                  disabled={action.busy}
                  aria-label={'Complete visit for ' + v.name}
                  onClick={() => setConfirm(v.id)}
                >
                  {words('Complete visit')}
                </button>
              ))}
          </div>
        ))
      ) : (
        <p className="caption">{empty}</p>
      )}
    </div>
  )
  return (
    <section id="shop-floor" className="shop-floor stack smallgap" aria-label="Live shop overview">
      <div className="row flex-wrap">
        <h2>{words('Shop floor')}</h2>
        <span className="caption" role="status">
          {waiting.length} {words('waiting ·')} {service.length} {words('in service · Updated')}{' '}
          {clock(d.now)}
        </span>
      </div>
      <h3>{words('Chairs right now')}</h3>
      <div className="chairs">
        {d.chairs.map((c) => {
          const occupant = service.find((v) => v.chair === c.id)
          return (
            <div key={c.id} className={c.active && !c.busy ? 'success' : 'info'}>
              <b>{c.name}</b>
              <div>
                ●{' '}
                {!c.active
                  ? words('Closed')
                  : occupant
                    ? words('In service')
                    : c.busy
                      ? 'Booked'
                      : 'Available'}
              </div>
              {occupant && <span className="caption">{occupant.name}</span>}
            </div>
          )
        })}
      </div>
      {action.feedback}
      {finished && d.role !== 'barber' && (
        <div className="info row flex-wrap">
          {words('Visit complete ·')} {visits.find((v) => v.id === finished)?.name}{' '}
          <CheckoutLink id={finished} day={d.today} />
        </div>
      )}
      {delayRisks(visits, d.now, estimatedDuration).map(({ visit, minutes }) => (
        <div key={visit.id} className="alert" role="status">
          <button className="link" onClick={() => open(visit.id)}>
            {clock(visit.starts_at)} · {visit.name}
          </button>{' '}
          {words('may start')} {minutes} {words('min late. Barber or chair still in use.')}
        </div>
      ))}
      <div className="floor-groups">
        {group('In service', service, 'No active services.')}
        {group('Waiting', waiting, 'No checked-in guests waiting.')}
        {group('Coming up', next, 'No more scheduled visits today.')}
      </div>
      <div className="floor-group">
        <h3>
          {words('Walk-in queue')} <span>{walkIns.length}</span>
        </h3>
        <p className="caption">
          {words('Wait estimates use recent barber and haircut times when available.')}
        </p>
        {walkIns.length ? (
          walkIns.map((v, i) => (
            <button key={v.id} className="floor-visit" onClick={() => open(v.id)}>
              <b>
                {i + 1}. {v.name}
              </b>
              <span>
                {v.title} {words('· Planned')} {clock(v.starts_at)}
              </span>
              <span className="caption">
                {words('Estimated wait ·')} {estimatedWait.get(v.id) ?? 0} min
              </span>
            </button>
          ))
        ) : (
          <p className="caption">{words('No walk-ins are waiting.')}</p>
        )}
      </div>
      <div className="floor-group">
        <h3>{words('Quick check-in')}</h3>
        {arrivals.length ? (
          arrivals.map((v) => (
            <div key={v.id} className="row flex-wrap">
              <button className="floor-visit" onClick={() => open(v.id)}>
                <b>{v.name}</b>
                {v.ticket && (
                  <span className="caption">
                    {words('Ticket')} {v.ticket}
                  </span>
                )}
                <span>
                  {clock(v.starts_at)} · {v.title}
                </span>
              </button>
              <button
                className="btn secondary small"
                disabled={action.busy}
                aria-label={'Check in ' + v.name}
                onClick={() => advance(v.id, 'checked-in')}
              >
                {words('Check in')}
              </button>
            </div>
          ))
        ) : (
          <p className="caption">{words('No arrivals expected within an hour.')}</p>
        )}
      </div>
      {!!late.length && (
        <div className="floor-group">
          <h3>{words('Late arrivals')}</h3>
          {late.map((v) => (
            <button key={v.id} className="floor-visit late-visit" onClick={() => open(v.id)}>
              <b>{v.name}</b>
              {v.ticket && (
                <span className="caption">
                  {words('Ticket')} {v.ticket}
                </span>
              )}
              <span>
                {lateMinutes(v.starts_at, v.attendance, d.now)} {words('min late ·')}{' '}
                {clock(v.starts_at)}
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="floor-group">
        <h3>{words('Barber workload today')}</h3>
        {(d.workload || []).map((m) => {
          const percent = m.capacity ? Math.min(100, Math.round((m.reserved / m.capacity) * 100)) : 0
          return (
            <div className="workload-row" key={m.id}>
              <div className="row flex-wrap">
                <b>{m.name}</b>
                <span className="caption">
                  {m.capacity
                    ? m.reserved + ' / ' + m.capacity + ' min reserved'
                    : 'No scheduled capacity'}
                </span>
              </div>
              {!!m.capacity && (
                <div
                  className="workload-track"
                  role="progressbar"
                  aria-label={m.name + ' reserved capacity'}
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <i style={{ width: percent + '%' }} />
                </div>
              )}
            </div>
          )
        })}
      </div>
      <details className="floor-group">
        <summary>{words('Next seven days capacity')}</summary>
        <p className="caption">{words('Reserved time compared with available barber shift time.')}</p>
        {(d.weeklyWorkload || []).map((day) => {
          const percent = day.capacity
            ? Math.min(100, Math.round((day.reserved / day.capacity) * 100))
            : 0
          return (
            <div className="workload-row" key={day.day}>
              <div className="row flex-wrap">
                <b>{dateLabel(day.day, true)}</b>
                <span className="caption">
                  {day.capacity
                    ? day.reserved + ' / ' + day.capacity + ' min reserved'
                    : 'No scheduled barber capacity'}
                </span>
              </div>
              {!!day.capacity && (
                <div
                  className="workload-track"
                  role="progressbar"
                  aria-label={dateLabel(day.day, true) + ' reserved capacity'}
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <i style={{ width: percent + '%' }} />
                </div>
              )}
              {day.barbers.map((barber) => {
                const load = barber.capacity
                  ? Math.min(100, Math.round((barber.reserved / barber.capacity) * 100))
                  : 0
                return (
                  <div className="workload-row" key={barber.id}>
                    <div className="row flex-wrap">
                      <span>{barber.name}</span>
                      <span className="caption">
                        {barber.capacity ? barber.reserved + ' / ' + barber.capacity + ' min' : 'Off'}
                      </span>
                    </div>
                    {!!barber.capacity && (
                      <div
                        className="workload-track"
                        role="progressbar"
                        aria-label={barber.name + ' capacity on ' + dateLabel(day.day, true)}
                        aria-valuenow={load}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <i style={{ width: load + '%' }} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
      </details>
    </section>
  )
}
