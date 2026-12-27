import { useWords } from '@/components/words'
import { api, Dialog, useAction, useLoad, LoadState } from './ui'
import { Fragment, useRef, useState } from 'react'
import {
  clock,
  midnight,
  minute,
  stateName,
  weekday,
  type Dashboard,
  type Member,
  type Visit,
} from '@/lib/model'

type Proposal = { v: Visit; time: string; target: Pick<Member, 'id' | 'name'> }
function ReviewDrop({
  day,
  proposal,
  close,
  done,
}: {
  day: string
  proposal: Proposal
  close: () => void
  done: () => Promise<void>
}) {
  const words = useWords()

  const { v, time, target } = proposal
  const slot = useLoad<{ times: string[] }>('slots', { day, id: v.id, barber: target.id })
  const a = useAction()
  return (
    <Dialog
      title="Review time change"
      close={() => {
        if (!a.busy) close()
      }}
    >
      <div className="stack">
        <b>
          {v.name} · {v.title}
        </b>
        <p>
          {words('Current ·')} {clock(v.starts_at)} · {v.assigned}
        </p>
        <p>
          {words('Proposed ·')} {clock(time)} · {target.name}
        </p>
        {!slot.data ? (
          <LoadState {...slot} />
        ) : slot.data.times.includes(time) ? (
          <>
            <p>
              {words(
                'The original booking stays in place until the guest accepts. This opening is not held.',
              )}
            </p>
            <button
              className="btn"
              disabled={a.busy}
              onClick={() =>
                void a.run(async () => {
                  await api('propose', {
                    id: v.id,
                    time,
                    barber: target.id,
                    expectedStart: v.starts_at,
                    expectedBarber: v.barber,
                  })
                  await done()
                })
              }
            >
              {words('Send proposal')}
            </button>
          </>
        ) : (
          <p className="alert" role="alert">
            {words('Unavailable. Choose another slot with enough time for service and cleanup.')}
          </p>
        )}
        {a.feedback}
        <button className="link" disabled={a.busy} onClick={close}>
          {words('Cancel')}
        </button>
      </div>
    </Dialog>
  )
}
export function VisualCalendar({
  d,
  day,
  team: tracks,
  visits,
  open,
  refresh,
}: {
  d: Dashboard
  day: string
  team: Pick<Member, 'id' | 'name'>[]
  visits: Visit[]
  open: (id: string) => void
  refresh: () => Promise<void>
}) {
  const words = useWords()

  const viewport = useRef<HTMLDivElement>(null)
  const dragging = useRef<Visit | null>(null)
  const [drop, review] = useState<Proposal | null>(null)
  const [notice, say] = useState('')
  const movable = (v: Visit) =>
    d.role !== 'barber' &&
    v.state === 'confirmed' &&
    v.attendance === 'scheduled' &&
    !v.proposed_at &&
    Date.parse(v.starts_at) > d.now
  const base = midnight(day)
  const hours = d.overrides.find((h) => h.day === day) || d.hours.find((h) => h.dow === weekday(day))
  const shown = visits.filter((v) => !['cancelled', 'no-show'].includes(v.state))
  const start = Math.max(
    0,
    Math.floor(
      Math.min(hours?.opens ?? 540, ...shown.map((v) => (Date.parse(v.starts_at) - base) / minute)) / 60,
    ) * 60,
  )
  const end = Math.min(
    1440,
    Math.ceil(
      Math.max(hours?.closes ?? 1140, ...shown.map((v) => (Date.parse(v.ends_at) - base) / minute)) / 60,
    ) * 60,
  )
  const height = Math.max(60, end - start) * 1.25
  const ticks = Array.from({ length: Math.floor((end - start) / 60) + 1 }, (_, i) => start + i * 60)
  const now = (d.now - base) / minute
  const current = now >= start && now < end
  const next = shown.find(
    (v) =>
      v.barber &&
      Date.parse(v.starts_at) >= d.now &&
      v.attendance === 'scheduled' &&
      tracks.some((m) => m.id === v.barber),
  )
  return (
    <>
      {drop && (
        <ReviewDrop
          day={day}
          proposal={drop}
          close={() => review(null)}
          done={async () => {
            review(null)
            say('Proposal saved. Waiting for the guest to accept.')
            await refresh()
          }}
        />
      )}
      {notice && (
        <p role="status" className="info">
          {notice}
        </p>
      )}
      {shown.some(movable) && (
        <p className="caption">
          {words(
            'Drag a future booking to suggest a time, or open it and select “Propose another time”.',
          )}
        </p>
      )}
      <div className="row flex-wrap">
        {current && (
          <button
            className="link"
            onClick={() => viewport.current?.scrollTo({ top: Math.max(0, (now - start) * 1.25 - 90) })}
          >
            {words('Jump to now ·')} {clock(d.now)}
          </button>
        )}
        {next && (
          <button
            className="link"
            onClick={() => {
              const el = viewport.current?.querySelector<HTMLButtonElement>('[data-upcoming]')
              el?.focus({ preventScroll: true })
              el?.scrollIntoView({ block: 'center', inline: 'center' })
            }}
          >
            {words('Next visit ·')} {clock(next.starts_at)}
          </button>
        )}
      </div>
      <div ref={viewport} className="timeline-scroll" aria-label="Visual appointment calendar">
        <div
          className="timeline-grid"
          style={{
            gridTemplateColumns: '76px repeat(' + Math.max(1, tracks.length) + ', minmax(170px, 1fr))',
          }}
        >
          <div className="timeline-heading">{words('Time')}</div>
          {tracks.map((m) => (
            <div className="timeline-heading" key={m.id}>
              {m.name}
            </div>
          ))}
          <div className="timeline-axis" style={{ height }}>
            {ticks.map((t) => (
              <span key={t} style={{ top: (t - start) * 1.25 }}>
                {clock(base + t * minute)}
              </span>
            ))}
          </div>
          {tracks.map((m) => (
            <div
              key={m.id}
              className="timeline-track"
              style={{ height }}
              onDragOver={(e) => {
                if (dragging.current) {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                }
              }}
              onDrop={(e) => {
                const v = dragging.current
                if (!v || !movable(v)) return
                e.preventDefault()
                dragging.current = null
                const position = (e.clientY - e.currentTarget.getBoundingClientRect().top) / 1.25 + start
                const ms = base + Math.round(position / d.shop.grid) * d.shop.grid * minute
                if (ms === Date.parse(v.starts_at) && v.barber === m.id) {
                  say('Choose a different time or barber.')
                  return
                }
                if (ms >= base + 1440 * minute) {
                  say('Choose a time within the day.')
                  return
                }
                review({ v, time: new Date(ms).toISOString(), target: m })
              }}
            >
              {ticks.map((t) => (
                <i key={t} style={{ top: (t - start) * 1.25 }} />
              ))}
              {current && (
                <div aria-hidden="true" className="timeline-now" style={{ top: (now - start) * 1.25 }} />
              )}
              {d.periods
                .filter((p) => p.staff === m.id && ['break', 'leave'].includes(p.kind))
                .map((p) => {
                  const periodStart = Math.max(Date.parse(p.starts_at), base + start * minute)
                  const periodEnd = Math.min(Date.parse(p.ends_at), base + end * minute)
                  if (periodEnd <= periodStart) return null
                  return (
                    <div
                      key={p.id}
                      className="timeline-unavailable"
                      style={{
                        top: ((periodStart - base - start * minute) / minute) * 1.25,
                        height: Math.max(18, ((periodEnd - periodStart) / minute) * 1.25),
                      }}
                      title={
                        (p.kind === 'break' ? 'Break' : 'Leave') +
                        ' · ' +
                        clock(periodStart) +
                        ' to ' +
                        clock(periodEnd)
                      }
                    >
                      {p.kind === 'break' ? words('Break') : words('Leave')}
                    </div>
                  )
                })}
              {shown
                .filter((v) => v.barber === m.id)
                .map((v) => {
                  const top = Math.max(
                    0,
                    ((Date.parse(v.starts_at) - base - start * minute) / minute) * 1.25,
                  )
                  const blockHeight = Math.max(
                    24,
                    ((Date.parse(v.ends_at) - Date.parse(v.starts_at)) / minute) * 1.25,
                  )
                  const cleanupMinutes = Math.max(
                    0,
                    (Date.parse(v.blocked_until) - Date.parse(v.ends_at)) / minute,
                  )
                  const cleanup = cleanupMinutes * 1.25
                  return (
                    <Fragment key={v.id}>
                      {cleanup > 0 && (
                        <div
                          className="timeline-buffer"
                          style={{ top: top + blockHeight, height: cleanup }}
                          aria-label={
                            clock(v.ends_at) + ' to ' + clock(v.blocked_until) + ' chair cleanup'
                          }
                        />
                      )}
                      <button
                        className={'timeline-visit ' + (v.state === 'confirmed' ? 'confirmed' : '')}
                        draggable={movable(v)}
                        onDragStart={(e) => {
                          if (!movable(v)) {
                            e.preventDefault()
                            return
                          }
                          dragging.current = v
                          say('')
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('application/x-librebarber-visit', v.id)
                        }}
                        onDragEnd={() => {
                          dragging.current = null
                        }}
                        data-upcoming={next?.id === v.id || undefined}
                        style={{ top, height: blockHeight }}
                        onClick={() => open(v.id)}
                        aria-label={
                          v.name +
                          ', ' +
                          clock(v.starts_at) +
                          ', ' +
                          stateName(v) +
                          (cleanup > 0 ? ', ' + cleanupMinutes + ' minute cleanup buffer' : '')
                        }
                      >
                        <b>{v.name}</b>
                        <span>
                          {clock(v.starts_at)} · {v.title}
                        </span>
                      </button>
                    </Fragment>
                  )
                })}
            </div>
          ))}
        </div>
        {!!visits.filter((v) => ['cancelled', 'no-show'].includes(v.state)).length && (
          <p className="caption">
            {words('Cancelled and no-show visits are available in Agenda view.')}
          </p>
        )}
        {!!shown.some((v) => v.barber && v.cleanup > 0) && (
          <p className="caption">
            {words(
              'Pale brass blocks show chair cleanup time. The chair stays unavailable during this window.',
            )}
          </p>
        )}
        {!!d.periods.some((p) => ['break', 'leave'].includes(p.kind)) && (
          <p className="caption">
            {words('Gray blocks show scheduled breaks and leave. New bookings cannot use these times.')}
          </p>
        )}
      </div>
    </>
  )
}
