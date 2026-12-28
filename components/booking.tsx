'use client'
import { useDataSaver } from './data-saver'
import { Suggest } from './suggest'
import { useWords } from '@/components/words'
import { haircutStyles } from '@/content/styles'
import { bookingProof } from '@/lib/booking-proof'
import { pendingBooking, trackBooking, loadChoices, saveChoices } from './booking-draft'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { labels } from '@/lib/language'
import { paymentChoices, zoneName, zoneLabel } from '@/lib/business'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from '@phosphor-icons/react/dist/ssr/ArrowLeft'
import { CalendarBlank } from '@phosphor-icons/react/dist/ssr/CalendarBlank'
import {
  type Catalog,
  type Visit,
  addDay,
  clock,
  dateLabel,
  dayOf,
  midnight,
  minute,
  money,
  normalizePhone,
} from '@/lib/model'
import { api, ApiError, Arrow, Feedback, LoadState, Shell, Terms, useAction, useLoad } from './ui'
import { WaitlistJoin } from './waitlist'
import { PaymentGuide } from './payment-guide'
type Times = {
  compact?: string
  times: string[]
  next: string
  suggestions: string[]
  day: string
  closed: boolean
  gcash: boolean
  now: number
}
type TimeProps = {
  c: Catalog
  service: string
  barber: string
  day: string
  onDay: (s: string) => void
  value: string
  pick: (s: string) => void
  usual?: number
  offer?: string
  visit?: Visit
  onCoverage?: (b: boolean) => void
}
// Keep native Tab and activation behavior. Arrows only move focus within the current group.
function focusChoice(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'))
  const index = buttons.findIndex((button) => button === event.target)
  if (index < 0) return
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : event.key === 'ArrowRight'
          ? index + 1
          : event.key === 'ArrowLeft'
            ? index - 1
            : null
  if (next === null) return
  event.preventDefault()
  buttons[next]?.focus()
}

export function Times({
  c,
  service,
  barber,
  day,
  onDay,
  value,
  pick,
  visit,
  usual,
  offer,
  onCoverage,
}: TimeProps) {
  const words = useWords()

  const max = addDay(c.today, c.shop.days - 1)
  const duration = visit?.duration ?? c.services.find((s) => s.id === service)?.duration ?? 0
  const { data, error, refresh } = useLoad<Times>(
    'slots',
    { day, service, barber, id: visit?.id, offer },
    15000,
  )
  const manual = useAction()
  const date = useRef<HTMLInputElement>(null)
  const first = addDay(
    c.today,
    Math.max(
      0,
      Math.min(c.shop.days - 5, Math.round((midnight(day) - midnight(c.today)) / 86400000) - 2),
    ),
  )
  const [expanded, expand] = useState<number[]>([])
  const [changed, setChanged] = useState(false)
  const [suggested, setSuggested] = useState('')
  useEffect(() => {
    if (data) onCoverage?.(data.gcash)
  }, [data, onCoverage])
  useEffect(() => {
    if (data && value && !data.times.includes(value)) {
      setChanged(true)
      pick('')
    }
  }, [data, value, pick])
  useEffect(() => {
    if (!suggested || data?.day !== day) return
    if (data.times.includes(suggested)) {
      setChanged(false)
      pick(suggested)
    } else setChanged(true)
    setSuggested('')
  }, [data, day, pick, suggested])
  const select = (d: string) => {
    if (d >= c.today && d <= max) {
      onDay(d)
      pick('')
      setChanged(false)
      expand([])
    }
  }
  const availableTimes = (data?.times || []).filter(
    (t) => !visit || Date.parse(t) !== Date.parse(visit.starts_at),
  )
  const target = visit
    ? midnight(day) + Date.parse(visit.starts_at) - midnight(dayOf(visit.starts_at))
    : usual !== undefined
      ? midnight(day) + usual * minute
      : 0
  const alternatives = target
    ? [...availableTimes]
        .sort((a, b) => Math.abs(Date.parse(a) - target) - Math.abs(Date.parse(b) - target))
        .slice(0, visit ? 3 : 1)
    : []
  const groups = [
    availableTimes.filter((s) => Date.parse(s) < midnight(day) + 720 * minute),
    availableTimes.filter((s) => Date.parse(s) >= midnight(day) + 720 * minute),
  ]
  return (
    <div className="stack">
      <div className="row">
        <label className="flex gap-2 items-center font-semibold relative min-h-11 cursor-pointer date-open">
          <CalendarBlank size={20} />
          {new Date(midnight(day)).toLocaleString('en-US', {
            month: 'long',
            year: 'numeric',
            timeZone: zoneName(),
          })}
          <input
            className="picker"
            aria-label={words('Calendar date')}
            type="date"
            ref={date}
            min={c.today}
            max={max}
            value={day}
            onClick={() => {
              try {
                date.current?.showPicker?.()
              } catch {
                date.current?.focus()
              }
            }}
            onChange={(e) => select(e.target.value)}
          />
        </label>
        <div className="flex">
          <button
            className="icon"
            aria-label={words('Previous dates')}
            disabled={day <= c.today}
            onClick={() => select(addDay(day, -5) < c.today ? c.today : addDay(day, -5))}
          >
            <ArrowLeft size={20} />
          </button>
          <button
            className="icon"
            aria-label={words('Next dates')}
            disabled={day >= max}
            onClick={() => select(addDay(day, 5) > max ? max : addDay(day, 5))}
          >
            <Arrow />
          </button>
        </div>
      </div>
      <div
        className="grid grid-cols-5 gap-2"
        role="group"
        aria-label={words('Available dates')}
        onKeyDown={focusChoice}
      >
        {Array.from({ length: Math.min(5, c.shop.days) }, (_, i) => addDay(first, i)).map((d) => (
          <button
            className="day"
            aria-pressed={day === d}
            key={d}
            aria-label={dateLabel(d)}
            onClick={() => select(d)}
          >
            {dateLabel(d, true).slice(0, 3)}
            <b>{Number(d.slice(-2))}</b>
          </button>
        ))}
      </div>
      <div className="row">
        <span className="caption" role="status">
          {data ? words('Availability checked at ') + clock(data.now) : words('Checking availability')}
        </span>
        <button className="link" disabled={manual.busy} onClick={() => void manual.run(refresh)}>
          {manual.busy ? words('Refreshing…') : words('Refresh times')}
        </button>
      </div>
      {changed && (
        <p className="alert" role="status">
          {words('Your selected time became unavailable. Please choose another.')}
        </p>
      )}
      {error ? (
        <Feedback error={error} retry={refresh} />
      ) : !data ? (
        <LoadState error="" refresh={refresh} />
      ) : !availableTimes.length ? (
        <div className="info stack">
          <b>
            {data.closed
              ? words('The shop is closed on this date.')
              : visit
                ? words('No other times on this date.')
                : words('No times left for this selection.')}
          </b>
          {!!data.suggestions.length && (
            <div className="stack smallgap">
              <span className="caption">{words('Next available options')}</span>
              {data.suggestions.map((option) => (
                <button
                  key={option}
                  className="link self-start"
                  onClick={() => {
                    setSuggested(option)
                    onDay(dayOf(option))
                    pick('')
                  }}
                >
                  {dateLabel(option, true)} · {clock(option)}
                </button>
              ))}
            </div>
          )}
          {data.next ? (
            <button className="link" onClick={() => select(data.next)}>
              {words('Next free date ·')} {dateLabel(data.next, true)}
            </button>
          ) : visit && day < max ? (
            <button className="link" onClick={() => select(addDay(day, 1))}>
              {words('Try next date')}
            </button>
          ) : (
            <span>{words('Try another barber or date.')}</span>
          )}
          {!data.next && day !== c.today && (
            <button className="link" onClick={() => select(c.today)}>
              {words('Check from today')}
            </button>
          )}
          {!visit && c.shop.reservations && (
            <WaitlistJoin
              key={day + service + barber}
              user={c.user}
              day={day}
              service={service}
              barber={barber}
            />
          )}
        </div>
      ) : (
        <>
          {!value && !visit && (
            <div className="info row flex-wrap">
              <span>
                <b>{words('Earliest available')}</b> · {clock(data.times[0])}
              </span>
              <button
                className="btn small"
                onClick={() => {
                  setChanged(false)
                  pick(data.times[0])
                }}
              >
                {words('Choose this time')}
              </button>
            </div>
          )}
          {!value && !visit && data.compact && data.compact !== data.times[0] && (
            <button
              className="link self-start"
              onClick={() => {
                setChanged(false)
                pick(data.compact!)
              }}
            >
              {words('Choose')} {clock(data.compact)} {words('· helps avoid a gap in the schedule')}
            </button>
          )}
          {!!alternatives.length && (visit || !value) && (
            <div className="info stack smallgap">
              <b>
                {visit
                  ? words('Closest alternatives')
                  : words('Closest to your previous time · ') + clock(target)}
              </b>
              <div
                className="times"
                role="group"
                aria-label={words('Closest alternatives')}
                onKeyDown={focusChoice}
              >
                {alternatives.map((t) => (
                  <button key={t} className="time" aria-pressed={value === t} onClick={() => pick(t)}>
                    {clock(t)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {value && !data.times.includes(value) && (
            <Feedback error="This time just became unavailable. Choose another time." />
          )}
          {groups.map(
            (group, i) =>
              group.length > 0 && (
                <div className="stack smallgap" key={i}>
                  <div className="row">
                    <b>{labels(c.shop.profile.language)(i ? 'Afternoon' : 'Morning')}</b>
                    <span className="caption">
                      {zoneLabel() === 'Manila' ? 'Philippine' : zoneLabel()} {words('time')}
                    </span>
                  </div>
                  <div
                    className="times"
                    role="group"
                    aria-label={labels(c.shop.profile.language)(i ? 'Afternoon' : 'Morning')}
                    onKeyDown={focusChoice}
                  >
                    {group
                      .filter((t, n) => expanded.includes(i) || n < 6 || t === value)
                      .map((t) => (
                        <button
                          className="time"
                          key={t}
                          aria-pressed={value === t}
                          onClick={() => {
                            setChanged(false)
                            pick(t)
                          }}
                        >
                          {clock(t)}
                        </button>
                      ))}
                  </div>
                  {group.length > 6 && (
                    <button
                      className="link self-start"
                      aria-expanded={expanded.includes(i)}
                      onClick={() =>
                        expand((old) => (old.includes(i) ? old.filter((n) => n !== i) : [...old, i]))
                      }
                    >
                      {expanded.includes(i) ? 'Fewer' : 'More'} {i ? 'afternoon' : 'morning'}{' '}
                      {words('times')}
                    </button>
                  )}
                </div>
              ),
          )}
          {value && data.times.includes(value) && (
            <div className="row info">
              <span>
                <b>
                  {clock(value)} – {clock(Date.parse(value) + duration * minute)}
                </b>
                <span className="caption block">
                  {duration} {words('minute haircut ·')}{' '}
                  {zoneLabel() === 'Manila' ? 'Philippine' : zoneLabel()} {words('time')}
                </span>
              </span>
              <button className="link" onClick={() => pick('')}>
                {words('Clear')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function Barber({
  c,
  service,
  value,
  pick,
  all = false,
  review,
}: {
  c: Catalog
  service: string
  value: string
  pick: (s: string) => void
  all?: boolean
  review?: (id: string, next: string) => void
}) {
  const lean = useDataSaver()
  const words = useWords()

  const team = c.team.filter(
    (m) => m.skills.includes(service) && m.active !== false && m.barber !== false,
  )
  const [show, setShow] = useState(false)
  const preview = useLoad<{ previews: { id: string; next: string | null }[] }>(
    'barberpreview',
    { service },
    0,
    show && team.length > 0,
  )
  return (
    <div className="stack smallgap">
      <label>
        {labels(c.shop.profile.language)('Barber')}
        {team.length === 1 && !all ? (
          <span className="info mt-2 block">
            {team[0].name} {words('· Only eligible barber')}
          </span>
        ) : (
          <select value={value} onChange={(e) => pick(e.target.value)}>
            <option value="">{labels(c.shop.profile.language)('Any available barber')}</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
      </label>
      {!!team.length && (
        <details onToggle={(e) => setShow(e.currentTarget.open)}>
          <summary className="link">{words('Explore barber availability')}</summary>
          {show &&
            (!preview.data ? (
              <LoadState {...preview} />
            ) : (
              <div className="barber-grid">
                {team.map((m) => {
                  const next = preview.data?.previews.find((p) => p.id === m.id)?.next
                  return (
                    <div className="barber-card stack smallgap" key={m.id}>
                      <div className="barber-identity">
                        {!lean && m.photo ? (
                          <img alt="" width={56} height={56} src={'/shop-image/' + m.photo} />
                        ) : (
                          <span aria-hidden>
                            {m.name
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((word) => word[0])
                              .join('')
                              .toUpperCase()}
                          </span>
                        )}
                        <b>{m.name}</b>
                      </div>
                      <span className="caption">
                        {words('Services ·')}{' '}
                        {c.services
                          .filter((s) => m.skills.includes(s.id))
                          .map((s) => s.name)
                          .join(', ')}
                      </span>
                      <span>
                        {next
                          ? words('Next available · ') + dateLabel(next, true) + ' at ' + clock(next)
                          : 'No times in the next 7 days'}
                      </span>
                      <button type="button" className="link self-start" onClick={() => pick(m.id)}>
                        {value === m.id ? words('Selected') : words('Choose ') + m.name}
                      </button>
                      {review && next && (
                        <button
                          type="button"
                          className="btn secondary small"
                          onClick={() => review(m.id, next)}
                        >
                          {words('Review')} {m.name}
                          {words('’s next slot')}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
        </details>
      )}
    </div>
  )
}
export function Move({
  c,
  v,
  propose,
  done,
}: {
  c: Catalog
  v: Visit
  propose?: boolean
  done: () => Promise<void>
}) {
  const words = useWords()
  const [day, setDay] = useState(dayOf(v.starts_at) < c.today ? c.today : dayOf(v.starts_at)),
    [time, pick] = useState(''),
    [barber, set] = useState(v.preferred || ''),
    a = useAction()
  return (
    <div className="stack">
      <p>
        {v.title} · {v.duration} min · {money(v.price)}
      </p>
      <Barber
        c={c}
        service={v.service}
        value={barber}
        pick={(s) => {
          set(s)
          pick('')
        }}
        all
      />
      <Times
        c={c}
        day={day}
        onDay={setDay}
        service={v.service}
        barber={barber}
        value={time}
        pick={pick}
        visit={v}
      />
      {a.feedback}
      <button
        className="btn"
        disabled={!time || a.busy}
        onClick={() =>
          a.run(async () => {
            await api(propose ? 'propose' : 'move', { id: v.id, time, barber })
            await done()
          })
        }
      >
        {propose ? words('Propose for customer approval') : words('Save new time')}
      </button>
    </div>
  )
}
export function Book() {
  const words = useWords()

  const [pending, set] = useState(pendingBooking)
  const a = useAction()
  const l = useLoad<Catalog>('catalog')
  if (pending)
    return (
      <Shell narrow>
        <h1>{words('Check your last booking')}</h1>
        <p>
          {words(
            'Your browser missed the result. Check before booking again. This won’t send another request.',
          )}
        </p>
        {a.feedback}
        <button
          className="btn"
          disabled={a.busy}
          onClick={() =>
            a.run(async () => {
              const result = await api<{ found: boolean }>('check-booking', pending)
              if (!result.found)
                throw Error(
                  'No matching booking found. Check My bookings or contact the shop before trying again.',
                )
              await trackBooking()
              location.replace('/bookings')
            })
          }
        >
          {words('Check booking status')}
        </button>
        <a className="link" href="/bookings">
          {words('My bookings')}
        </a>
        <button
          className="link"
          disabled={a.busy}
          onClick={async () => {
            await trackBooking()
            set(null)
          }}
        >
          {words('I checked already. Start over')}
        </button>
      </Shell>
    )
  return (
    <Shell>
      {!l.data ? (
        <LoadState {...l} />
      ) : !l.data.shop.reservations || !l.data.services.length ? (
        <div className="narrow stack">
          <h1>
            {l.data.shop.reservations
              ? words('No haircuts listed yet')
              : words('Reservations are paused')}
          </h1>
          <p>{words('Contact the shop to ask about walk-ins or check an existing booking below.')}</p>
          <a className="btn secondary" href="/bookings">
            {words('View my bookings')}
          </a>
          <a className="link" href={l.data.shop.facebook}>
            {words('Contact the shop')}
          </a>
        </div>
      ) : (
        <Wizard c={l.data} />
      )}
    </Shell>
  )
}
function Wizard({ c }: { c: Catalog }) {
  const lean = useDataSaver()
  const words = useWords()

  const t = labels(c.shop.profile.language)
  const router = useRouter()
  const [navigating, transition] = useTransition()
  const params = new URLSearchParams(location.search),
    requested = params.get('time') || '',
    requestedMs = Date.parse(requested),
    validTime =
      Number.isFinite(requestedMs) &&
      requestedMs > c.now &&
      dayOf(requestedMs) >= c.today &&
      dayOf(requestedMs) < addDay(c.today, c.shop.days),
    repeat = params.get('repeat') === '1' && c.services.some((s) => s.id === params.get('service')),
    usual =
      repeat && /^\d{1,4}$/.test(params.get('usual') || '') && Number(params.get('usual')) < 1440
        ? Number(params.get('usual'))
        : undefined,
    initial =
      c.services.find((s) => s.id === params.get('service')) ||
      c.services.find((s) => c.team.find((m) => m.id === params.get('barber'))?.skills.includes(s.id)) ||
      c.services[0]
  const [draft, offerDraft] = useState(() => (!location.search ? loadChoices(c) : null))
  const favoriteKey = 'librebarber:favorite:' + (c.uid || 'guest')
  const [favorite, remember] = useState(() => {
    try {
      const id = localStorage.getItem(favoriteKey)
      return c.team.find((m) => m.id === id)?.id || ''
    } catch {
      return ''
    }
  })
  function saveFavorite(id: string) {
    try {
      if (id) localStorage.setItem(favoriteKey, id)
      else localStorage.removeItem(favoriteKey)
      remember(id)
      a.fail('')
    } catch {
      a.fail('This browser blocked saving your favorite. You can still choose a barber.')
    }
  }
  const methods = paymentChoices(c.shop.profile.payment)
  const [method, setMethod] = useState(methods[0])
  const [service, setService] = useState(initial.id),
    [choice, setChoice] = useState(params.get('barber') ?? favorite),
    [step, setStep] = useState(validTime || repeat ? 2 : 1),
    [day, onDay] = useState(validTime ? dayOf(requestedMs) : c.today),
    [time, pick] = useState(validTime ? requested : ''),
    [name, setName] = useState(c.profile?.name || ''),
    [phone, setPhone] = useState(c.profile?.phone || ''),
    [remind, setRemind] = useState(false),
    [email, setEmail] = useState(''),
    [mode, setMode] = useState(c.gcash ? 'hold' : 'request'),
    [coverage, setCoverage] = useState(c.gcash)
  const s = c.services.find((s) => s.id === service) ?? c.services[0],
    team = c.team.filter((m) => m.skills.includes(s.id)),
    barber = (team.length === 1 ? team[0] : team.find((m) => m.id === choice))?.id || '',
    offer =
      service === params.get('service') &&
      barber === params.get('barber') &&
      day === dayOf(validTime ? requestedMs : c.now)
        ? params.get('offer') || undefined
        : undefined,
    needsOfferSignIn = !!offer && !c.user,
    preferred = team.find((m) => m.id === barber)?.name || 'Any available barber'
  const gcash = coverage && s.deposit > 0 && (!time || Date.parse(time) > c.now + c.shop.hold * minute),
    hold = gcash && mode === 'hold',
    a = useAction(),
    key = useRef({ signature: '', id: '' })
  useEffect(() => {
    if (step > 1 && !offer) saveChoices({ service: s.id, barber, day })
  }, [step, s.id, barber, day, offer])
  const title = useRef<HTMLHeadingElement>(null)
  const previousStep = useRef(step)
  useEffect(() => {
    if (step !== previousStep.current) title.current?.focus({ preventScroll: true })
    previousStep.current = step
  }, [step])
  const go = (n: number) => {
    offerDraft(null)
    if (n === 1) saveChoices()
    a.fail('')
    setStep(n)
    window.scrollTo({ top: 0 })
  }
  const date =
    time &&
    dateLabel(time, true) + ' · ' + clock(time) + ' – ' + clock(Date.parse(time) + s.duration * minute)
  async function express() {
    const read = (day: string) => api<Times>('slots', { day, service: s.id, barber })
    let result = await read(c.today)
    if (!result.times.length && result.suggestions.length)
      result = { ...result, day: dayOf(result.suggestions[0]), times: result.suggestions }
    if (!result.times.length)
      throw Error('No opening found. Choose another barber or see available times to join the waitlist.')
    onDay(result.day)
    pick(result.times[0])
    setCoverage(result.gcash)
    go(3)
  }
  async function send() {
    if (!name.trim()) throw Error('Enter your name or the guardian’s name.')
    if (!normalizePhone(phone))
      throw Error('Enter your country code and number, or a Philippine 09 number.')
    const body = {
      service: s.id,
      barber,
      time,
      name,
      phone,
      method,
      revision: c.shop.revision,
      currency: c.shop.profile.currency,
      zone: c.shop.profile.zone,
      mode: hold ? 'hold' : 'request',
      offer: time === requested ? offer : undefined,
      price: s.price,
      deposit: s.deposit,
      duration: s.duration,
      cleanup: s.cleanup,
      reminderEmail: remind ? email : '',
    }
    if (!navigator.onLine) throw Error('Reconnect to submit. Your details are still here.')
    const signature = JSON.stringify(body)
    if (key.current.signature !== signature) key.current = { signature, id: crypto.randomUUID() }
    try {
      await trackBooking(
        key.current.id,
        bookingProof(key.current.id, c.uid ?? null, body.mode, body, body.reminderEmail.toLowerCase()),
      )
      // The booking response already installs the guest cookie. Only shared links need exchange.
      await api('book', { ...body, key: key.current.id })
      await trackBooking()
      saveChoices()
      transition(() => router.replace('/bookings'))
    } catch (e) {
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) await trackBooking()
      if (e instanceof ApiError && e.status === 409) {
        setStep(2)
        pick('')
        window.scrollTo(0, 0)
      }
      throw e
    }
  }
  return (
    <div className="wizard">
      <div className="stack">
        <ol className="booking-steps" aria-label="Booking progress">
          {[t('Haircut'), t('Time'), t('Review')].map((label, index) => (
            <li
              key={label}
              aria-current={step === index + 1 ? 'step' : undefined}
              className={step > index + 1 ? 'complete' : ''}
            >
              {step > index + 1 ? (
                <button
                  className="step-back"
                  disabled={a.busy || navigating}
                  onClick={() => go(index + 1)}
                  aria-label={'Return to ' + label}
                >
                  <span aria-hidden="true">✓</span>
                  {label}
                </button>
              ) : (
                <>
                  <span>{index + 1}</span>
                  {label}
                </>
              )}
            </li>
          ))}
        </ol>
        <p className="caption" aria-live="polite">
          {c.shop.profile.language === 'fil' ? 'Hakbang' : 'Step'} {step} / 3 ·{' '}
          {step === 1
            ? t('Choose a haircut')
            : step === 2
              ? time
                ? date
                : t('Pick a time')
              : t('Check details before sending')}
        </p>
        <h1 ref={title} tabIndex={-1}>
          {[t('Choose a haircut'), t('Pick a time'), t('Review & book')][step - 1]}
        </h1>
        {draft && step === 1 && !a.busy && (
          <div className="info stack smallgap">
            <strong>{words('Resume your selection?')}</strong>
            <p>
              {c.services.find((item) => item.id === draft.service)?.name} · {dateLabel(draft.day)}
              {words('. Choose a time from the latest availability.')}
            </p>
            <div className="row">
              <button
                className="link"
                onClick={() => {
                  setService(draft.service)
                  setChoice(draft.barber)
                  onDay(draft.day)
                  pick('')
                  go(2)
                }}
              >
                {words('Resume')}
              </button>
              <button
                className="link"
                onClick={() => {
                  saveChoices()
                  offerDraft(null)
                }}
              >
                {words('Discard')}
              </button>
            </div>
          </div>
        )}
        {step === 1 ? (
          <fieldset className="stack min-w-0" disabled={a.busy}>
            {!!c.shop.profile.branches.length && (
              <details className="info stack">
                <summary>
                  {words('Booking at')} {c.shop.profile.location}
                </summary>
                {c.shop.profile.branches.map((branch) => (
                  <a key={branch.url} className="link block" href={branch.url} rel="noreferrer">
                    {words('Book at')} {branch.name}
                  </a>
                ))}
              </details>
            )}
            {params.get('repeat') === '1' && !repeat && (
              <p className="info">
                {words('Your previous service is no longer listed. Choose a new haircut below.')}
              </p>
            )}
            <p>{c.shop.profile.inclusion}</p>
            <div className="stack smallgap">
              {c.services.map((item) => (
                <label className="choice" key={item.id}>
                  <input
                    type="radio"
                    name="haircut"
                    checked={service === item.id}
                    onChange={() => {
                      setService(item.id)
                      pick('')
                    }}
                  />
                  {!lean && item.photo && (
                    <img
                      width={60}
                      height={60}
                      src={'/shop-image/' + item.photo}
                      alt=""
                      className="cut-example"
                    />
                  )}
                  <span className="grow">
                    <b>{item.name}</b>
                    <span className="caption block">
                      {item.chair === 'adult' ? words('Adult') : words('Kids’')} {words('chair ·')}　
                      {item.duration} min
                    </span>
                  </span>
                  <strong>{money(item.price)}</strong>
                </label>
              ))}
            </div>
            <details className="style-examples">
              <summary>{words('Browse haircut ideas')}</summary>
              <div>
                {haircutStyles.map((style) => (
                  <a
                    key={style.slug}
                    href={'/styles/' + style.slug}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {!lean && (
                      <img
                        loading="lazy"
                        src={style.image.src}
                        width={180}
                        height={132}
                        alt={style.alt}
                      />
                    )}
                    <b className="link">{style.name}</b>
                    <p className="caption">{style.detail}</p>
                  </a>
                ))}
              </div>
            </details>
            <Barber
              c={c}
              service={service}
              value={barber}
              review={(id, next) =>
                void a.run(async () => {
                  const date = dayOf(next)
                  const result = await api<Times>('slots', { service: s.id, barber: id, day: date })
                  setChoice(id)
                  onDay(date)
                  setCoverage(result.gcash)
                  if (result.times.includes(next)) {
                    pick(next)
                    go(3)
                  } else {
                    pick('')
                    go(2)
                    a.fail('That opening was taken. Choose another time.')
                  }
                })
              }
              pick={(s) => {
                setChoice(s)
                pick('')
              }}
            />
            {(barber || favorite) && (
              <div className="row flex-wrap">
                {barber && barber !== favorite && (
                  <button type="button" className="link" onClick={() => saveFavorite(barber)}>
                    {words('Save')} {preferred} {words('as favorite on this device')}
                  </button>
                )}
                {favorite && (
                  <button type="button" className="link" onClick={() => saveFavorite('')}>
                    {words('Remove favorite ·')} {c.team.find((m) => m.id === favorite)?.name}
                  </button>
                )}
              </div>
            )}
            <p className="caption">
              {team.length
                ? 'Choose a name if you have a favorite.'
                : 'No barber currently offers this service. Choose another haircut or contact the shop.'}{' '}
              {s.eligibility}.
            </p>
            {!!team.length && (
              <Suggest
                key={service + ':' + barber}
                service={service}
                barber={barber}
                user={c.user}
                choose={(time) => {
                  onDay(dayOf(time))
                  pick(time)
                  go(2)
                }}
              />
            )}
            <div className="service-next">
              <span>
                {s.duration} min · {money(s.price)}
              </span>
              <button className="btn next" disabled={!team.length} onClick={() => go(2)}>
                {t('See available times')} <Arrow />
              </button>
            </div>
            {team.length > 0 && (
              <button className="btn secondary" onClick={() => void a.run(express)}>
                {a.busy ? 'Finding a time…' : 'Review earliest appointment'}
              </button>
            )}
            {a.feedback}
            {!c.user && (
              <p className="caption text-center">
                {words('Continue as a guest or')}{' '}
                <a href="/account" className="underline">
                  {words('sign in')}
                </a>
                .
              </p>
            )}
          </fieldset>
        ) : (
          <>
            <div className="summaryline row">
              <div>
                <strong>
                  {step === 2 ? s.name + ' · ' + s.duration + ' min · ' + money(s.price) : date}
                </strong>
                <p className="caption">
                  {step === 3 ? s.name + ' · ' + money(s.price) + ' · ' : ''}
                  {preferred}
                </p>
              </div>
              <button className="link" disabled={a.busy || navigating} onClick={() => go(step - 1)}>
                {t('Change')}
              </button>
            </div>
            {step === 2 && repeat && (
              <p className="info">
                {words('Your previous haircut is selected.')}{' '}
                {params.get('barber') && params.get('barber') !== barber
                  ? 'Your previous barber is unavailable for this service. Check the new selection above.'
                  : 'Choose a new time or change the haircut and barber.'}
              </p>
            )}
            {step === 2 ? (
              <>
                {needsOfferSignIn && (
                  <p className="info">
                    {words('Sign in to the account that received this offer before booking this time.')}{' '}
                    <a className="link" href="/account">
                      {words('Go to account')}
                    </a>
                  </p>
                )}
                <Times
                  c={c}
                  day={day}
                  usual={usual}
                  onDay={onDay}
                  service={service}
                  barber={barber}
                  value={time}
                  pick={pick}
                  offer={c.user ? offer : undefined}
                  onCoverage={setCoverage}
                />
                {a.feedback}
                <div className={time ? 'time-review selected' : 'time-review'}>
                  {time && (
                    <span role="status">
                      <strong>{clock(time)}</strong>
                      <small>
                        {s.duration} min · {money(s.price)}
                      </small>
                    </span>
                  )}
                  <button
                    className="btn next"
                    disabled={!time || needsOfferSignIn}
                    onClick={() => go(3)}
                  >
                    {t('Continue')} <Arrow />
                  </button>
                </div>
              </>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  void a.run(send)
                }}
              >
                <fieldset className="stack min-w-0" disabled={a.busy || navigating}>
                  <div className="fields">
                    <label>
                      {s.chair === 'kids' ? t('Parent or guardian') : t('Your name')}
                      <input
                        required
                        autoComplete="name"
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <label>
                      {t('Mobile number')}
                      <input
                        type="tel"
                        required
                        maxLength={32}
                        autoComplete="tel"
                        placeholder="+63 912 345 6789"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </label>
                  </div>
                  {c.reminders && (
                    <div className="stack smallgap">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={remind}
                          onChange={(e) => setRemind(e.target.checked)}
                        />
                        {words('Email me booking updates and a reminder before my visit')}
                      </label>
                      {remind && (
                        <label>
                          {words('Reminder email')}
                          <input
                            type="email"
                            required
                            maxLength={254}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                          />
                          {c.shop.demo && (
                            <span className="caption">{words('Demo only. No email will be sent.')}</span>
                          )}
                        </label>
                      )}
                    </div>
                  )}
                  {gcash ? (
                    <label className="choice">
                      <input type="radio" name="mode" checked={hold} onChange={() => setMode('hold')} />
                      <span className="grow stack smallgap">
                        <span className="row flex-wrap">
                          <b>{t('GCash deposit')}</b>
                          <small>{words('Recommended')}</small>
                        </span>
                        <strong>
                          {money(s.deposit)} {words('now ·')} {money(s.price - s.deposit)}{' '}
                          {words('at the shop')}
                        </strong>
                        <span className="caption">
                          {words('Get priority while staff check your payment.')}
                        </span>
                      </span>
                    </label>
                  ) : (
                    c.shop.deposits && (
                      <p className="info">
                        {words(
                          'GCash review is unavailable for this checkout. Staff can review requests during shop hours.',
                        )}
                      </p>
                    )
                  )}
                  <label className="choice">
                    <input
                      type="radio"
                      name="mode"
                      checked={!hold}
                      onChange={() => setMode('request')}
                    />
                    <span>
                      <b>{t('Request without a deposit')}</b>
                      <span className="block caption">
                        {words('No hold. Pay')} {money(s.price)}{' '}
                        {words('at the shop. Staff approval is required.')}
                      </span>
                    </span>
                  </label>
                  <p className="caption">
                    {words('Change by')} {dateLabel(Date.parse(time) - c.shop.cutoff * minute, true)}{' '}
                    {words('at')} {clock(Date.parse(time) - c.shop.cutoff * minute)}
                    {words('. We use your details to manage this visit.')}
                  </p>
                  <div className="info stack smallgap">
                    <b>{words('What happens next')}</b>
                    <span>
                      {hold
                        ? 'Your slot is held temporarily. Submit your GCash reference for staff review before the hold ends.'
                        : 'Staff will review your request. Your time is confirmed only after staff approve it.'}
                    </span>
                  </div>
                  <label>
                    {t('Pay at the shop')}
                    <select value={method} onChange={(e) => setMethod(e.target.value)}>
                      {methods.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  {c.shop.profile.cancellation && <p>{c.shop.profile.cancellation}</p>}
                  {hold && <p className="caption">{c.shop.policy}</p>}
                  {hold && <PaymentGuide demo={c.shop.demo} />}
                  <Terms shop={c.shop} />
                  {a.feedback}
                  <button className="btn next" disabled={a.busy || navigating}>
                    {a.busy || navigating
                      ? 'Saving…'
                      : hold
                        ? 'Hold my slot for ' + c.shop.hold + ' min'
                        : t('Send request')}
                    <Arrow />
                  </button>
                </fieldset>
              </form>
            )}
          </>
        )}
      </div>
      <aside className="panel stack">
        <div className="eyebrow">{words('Your visit')}</div>
        <h2>{s.name}</h2>
        <p>
          {preferred}
          <br />
          {s.duration} {words('minutes')}
        </p>
        {time && <b>{date}</b>}
        <hr />
        <div className="row">
          <b>{words('Full price')}</b>
          <b>{money(s.price)}</b>
        </div>
        {step === 3 && hold && (
          <>
            <div className="row">
              <span>{words('Deposit now')}</span>
              <b>{money(s.deposit)}</b>
            </div>
            <div className="row">
              <span>{words('At the shop')}</span>
              <b>{money(s.price - s.deposit)}</b>
            </div>
          </>
        )}
        <p>{c.shop.address}</p>
      </aside>
    </div>
  )
}
