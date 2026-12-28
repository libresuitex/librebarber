'use client'
import { PinnedTools } from './pinned-tools'
import { useDataSaver } from './data-saver'
import { useWords } from '@/components/words'

import { CalendarBlank } from '@phosphor-icons/react/dist/ssr/CalendarBlank'
import { Tray } from '@phosphor-icons/react/dist/ssr/Tray'
import { CashRegister } from '@phosphor-icons/react/dist/ssr/CashRegister'
import { Users } from '@phosphor-icons/react/dist/ssr/Users'
import { Package } from '@phosphor-icons/react/dist/ssr/Package'
import { ChartBar } from '@phosphor-icons/react/dist/ssr/ChartBar'
import { Scissors } from '@phosphor-icons/react/dist/ssr/Scissors'
import { ListChecks } from '@phosphor-icons/react/dist/ssr/ListChecks'
import { Gear } from '@phosphor-icons/react/dist/ssr/Gear'
import { StaffSearch } from './staff-search'
import { ArrowsClockwise } from '@phosphor-icons/react/dist/ssr/ArrowsClockwise'
import { Empty } from './empty'
import { Appearance } from './appearance'
import { DayOverview } from './day-overview'
import { OnlinePause } from './online-pause'
import { Access } from './access'
import { useDeskLock } from './desk-lock'
import Link, { useLinkStatus } from 'next/link'
import { shopInstant, zoneLabel } from '@/lib/business'
import { useEffect, useState } from 'react'
import { ArrowLeft } from '@phosphor-icons/react/dist/ssr/ArrowLeft'
import { X } from '@phosphor-icons/react/dist/ssr/X'
import {
  addDay,
  clock,
  dateLabel,
  dayOf,
  minute,
  money,
  stateName,
  localField,
  type Dashboard,
  type Visit,
} from '@/lib/model'
import { Loading, api, Arrow, Copy, Dialog, Feedback, Logo, LoadState, useAction, useLoad } from './ui'

import { DeskQueue } from './desk-queue'
import { ShiftTools } from './shift-tools'
import { Briefing } from './briefing'

import { useScheduleSync } from './sync'

import { ClosingChecklist, DayCenter } from './day-center'

import { FirstDay, DayTour } from './first-day'
import dynamic from 'next/dynamic'
const Move = dynamic(() => import('./booking').then((m) => m.Move), { loading: Loading })
const Devices = dynamic(() => import('./devices').then((m) => m.Devices), { loading: Loading })
const Disruptions = dynamic(() => import('./disruptions').then((m) => m.Disruptions), {
  loading: Loading,
})
const Handover = dynamic(() => import('./handover').then((m) => m.Handover), { loading: Loading })
const Operations = dynamic(() => import('./operations').then((m) => m.Operations))
import { CheckoutLink, ShopFloor } from './shop-floor'
import { ServiceTimer } from './service-timer'
import { DailyOperations } from './daily-operations'
import { lateMinutes } from '@/lib/staff-ops'
import { issueGuidance, issueTypes, reviewTiming } from '@/lib/payment'
const Admin = dynamic(() => import('./owner').then((module) => module.Admin), { loading: Loading })
const VisualCalendar = dynamic(
  () => import('./visual-calendar').then((module) => module.VisualCalendar),
  { loading: Loading },
)
const PassportPanel = dynamic(() => import('./customers').then((m) => m.PassportPanel))
const Customers = dynamic(() => import('./customers'), { loading: Loading })
const Inventory = dynamic(() => import('./inventory'), { loading: Loading })
const Pos = dynamic(() => import('./pos'), { loading: Loading })
const Finance = dynamic(() => import('./finance'), { loading: Loading })
type Section =
  | 'customers'
  | 'inventory'
  | 'pos'
  | 'reports'
  | 'calendar'
  | 'requests'
  | 'team'
  | 'settings'
  | 'services'
type Refresh = () => Promise<void>
type Props = { d: Dashboard; refresh: Refresh }
const navGroups: { name: string; items: Section[] }[] = [
  { name: 'Front desk', items: ['calendar', 'requests', 'pos'] },
  { name: 'Business', items: ['customers', 'inventory', 'reports'] },
  { name: 'Manage shop', items: ['team', 'services', 'settings'] },
]
const navIcons = {
  calendar: CalendarBlank,
  requests: Tray,
  pos: CashRegister,
  customers: Users,
  inventory: Package,
  reports: ChartBar,
  team: Scissors,
  services: ListChecks,
  settings: Gear,
}
const navigation = {
  calendar: 'Calendar',
  pos: 'Checkout',
  inventory: 'Inventory',
  customers: 'Customers',
  requests: 'Requests & deposits',
  team: 'Team & chairs',
  services: 'Services',
  reports: 'Reports',
  settings: 'Settings',
}
function StaffLinkLabel({ label }: { label: string }) {
  const words = useWords()

  const { pending } = useLinkStatus()
  return <span aria-live="polite">{pending ? words('Opening…') : words(label)}</span>
}
function useCompactStaff() {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 949px)')
    const update = () => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return compact
}
function selectedVisit() {
  return typeof window === 'undefined' ? '' : new URLSearchParams(location.search).get('visit') || ''
}
export function Staff({ section }: { section: Section }) {
  const lean = useDataSaver()
  const words = useWords()

  const [date, setDate] = useState(() => {
      if (section !== 'calendar' || typeof window === 'undefined') return ''
      const day = new URLSearchParams(location.search).get('day') || ''
      return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : ''
    }),
    [menuOpen, setMenuOpen] = useState(false),
    l = useLoad<Dashboard>(
      ['customers', 'inventory', 'pos', 'reports'].includes(section)
        ? 'staff-access'
        : ['calendar', 'requests'].includes(section)
          ? section
          : 'admin',
      section === 'customers' ||
        section === 'inventory' ||
        section === 'pos' ||
        section === 'reports' ||
        section === 'team' ||
        section === 'services'
        ? { section }
        : date
          ? { day: date }
          : {},
      lean ? 60000 : 30000,
      true,
      section === 'settings',
    )
  const d = l.data,
    desk = useDeskLock(!!d)
  const stale = useScheduleSync(d?.cursor, l.refresh)
  const nav = (Object.keys(navigation) as Section[]).filter(
    (key) =>
      key === 'calendar' ||
      d?.role === 'owner' ||
      (['pos', 'requests'].includes(key) && d?.role === 'lead'),
  )
  useEffect(() => {
    if (!menuOpen) return
    document
      .querySelector<HTMLElement>('#staff-navigation a[aria-current], #staff-navigation a')
      ?.focus()
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        document.querySelector<HTMLButtonElement>('.staff-menu-toggle')?.focus()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menuOpen])
  if (desk.screen) return desk.screen
  return (
    <div className="staff-shell">
      <header className={'staffhead ' + (menuOpen ? 'menu-open' : '')}>
        <div className="wrap">
          <Logo />
          {d && (
            <StaffSearch
              key={d.uid + d.role}
              owner={d.role === 'owner'}
              actions={[
                ...(d.role !== 'barber'
                  ? [{ label: 'Add a walk-in', href: '/staff/calendar?visit=walk' }]
                  : []),
                ...nav.map((key) => ({ label: words(navigation[key]), href: '/staff/' + key })),
              ]}
            />
          )}
          {d && (
            <button
              className="staff-menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="staff-navigation"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? words('Close menu') : words('Staff menu')}
            </button>
          )}
          {d && (
            <nav id="staff-navigation" aria-label="Staff navigation">
              {navGroups.map((group) => {
                const items = group.items.filter((k) => nav.includes(k))
                return (
                  items.length > 0 && (
                    <div key={group.name} className="nav-group">
                      <span className="caption-3">{words(group.name)}</span>
                      {items.map((k) => {
                        const Icon = navIcons[k]
                        return (
                          <Link
                            prefetch={lean ? false : undefined}
                            key={k}
                            aria-current={k === section ? 'page' : undefined}
                            href={'/staff/' + k}
                          >
                            <Icon aria-hidden size={19} />
                            <StaffLinkLabel label={navigation[k]} />
                          </Link>
                        )
                      })}
                    </div>
                  )
                )
              })}
            </nav>
          )}
          <div className="staff-account flex gap-4 items-center">
            <Appearance />
            {d && (
              <span>
                {d.role === 'lead'
                  ? words('Shift lead')
                  : d.role === 'owner'
                    ? words('Owner')
                    : words('Barber')}
              </span>
            )}
            {d ? (
              <button
                title="Sign out to switch accounts. Staff screens lock after 10 minutes of inactivity."
                onClick={() => void desk.lock()}
              >
                {words('Sign out')}{' '}
              </button>
            ) : (
              <a href="/staff/login">{words('Staff sign-in')}</a>
            )}
          </div>
        </div>
      </header>
      {d && !menuOpen && (
        <nav className="shift-switch" aria-label="Shift shortcuts">
          {nav
            .filter((key) => key === 'calendar' || key === 'requests' || key === 'pos')
            .map((key) => {
              const Icon = navIcons[key]
              return (
                <Link
                  prefetch={lean ? false : undefined}
                  key={key}
                  href={'/staff/' + key}
                  aria-current={section === key ? 'page' : undefined}
                >
                  <Icon size={20} aria-hidden />
                  <StaffLinkLabel label={key === 'requests' ? 'Requests' : navigation[key]} />
                </Link>
              )
            })}
          <button onClick={() => void l.refresh()}>
            <ArrowsClockwise size={20} aria-hidden />
            {words('Refresh')}
          </button>
        </nav>
      )}
      <main id="main" className="staffbody">
        {stale && (
          <div className="alert" role="status">
            {words(
              'Schedule updates interrupted. We’ll refresh when connected. Check the visit before repeating a change.',
            )}
          </div>
        )}

        {!d ? (
          <div className="narrow stack">
            <LoadState {...l} />
            {l.error && (
              <a className="btn" href="/staff/login">
                {words('Staff sign-in')}
              </a>
            )}
          </div>
        ) : (
          <>
            <Feedback error={l.error} retry={l.refresh} />
            {d.role === 'owner' && <DayTour key={d.uid} uid={d.uid} section={section} />}
            {section === 'settings' && d.role === 'owner' && <Operations key={d.uid} uid={d.uid} />}
            {section === 'customers' ? (
              <Customers />
            ) : section === 'inventory' ? (
              <Inventory />
            ) : section === 'pos' ? (
              <Pos key={d.uid} uid={d.uid} today={d.today} />
            ) : section === 'reports' ? (
              <Finance today={d.today} />
            ) : section === 'calendar' ? (
              <Calendar d={d} day={date || d.today} setDay={setDate} refresh={l.refresh} />
            ) : section === 'requests' ? (
              <Queue d={d} refresh={l.refresh} />
            ) : (
              <Admin
                section={section}
                d={d}
                refresh={l.refresh}
                day={date || d.today}
                setDay={setDate}
              />
            )}
          </>
        )}
      </main>
    </div>
  )
}
function Calendar({ d, day, setDay, refresh }: Props & { day: string; setDay: (s: string) => void }) {
  const words = useWords()

  const [filter, setFilter] = useState(''),
    [focus, select] = useState(selectedVisit),
    [noShowsOnly, showNoShows] = useState(false),
    [columns, toggle] = useState(false)
  const mobile = useCompactStaff()
  const [quick, express] = useState(false)
  const desk = quick && day === d.today && d.role !== 'barber'
  const preference = 'librebarber:essentials:' + d.uid
  const [simple, setSimple] = useState(() => {
    try {
      return d.role === 'owner' && localStorage.getItem(preference) === 'on'
    } catch {
      return false
    }
  })
  const essentials = simple && d.role === 'owner'
  const barber = d.role === 'barber',
    team = d.team.filter((m) => !barber || m.id === d.uid),
    scoped = d.visits.filter((v) => !filter || v.barber === filter),
    visits = scoped.filter((v) => !noShowsOnly || v.state === 'no-show'),
    chosen = visits.find((v) => v.id === focus)
  const own =
    barber && day === d.today
      ? visits.filter(
          (v) => v.barber === d.uid && v.state === 'confirmed' && v.attendance !== 'completed',
        )
      : []
  const current =
    own.find((v) => v.attendance === 'in-service') ??
    own.find((v) => v.attendance === 'checked-in') ??
    own[0]
  function open(id: string) {
    select(id)
  }
  const panel =
    focus === 'walk' ? (
      <Walk
        ticket={desk}
        d={d}
        day={day}
        refresh={async () => {
          select('')
          await refresh()
        }}
      />
    ) : chosen ? (
      <VisitPanel key={chosen.id} v={chosen} d={d} refresh={refresh} />
    ) : (
      <p>{words('This visit is no longer available.')}</p>
    )
  const heading = (
    <div className="row flex-wrap calendar-heading">
      <div>
        <span className="caption-3">
          {day === d.today ? words('Today') : 'Schedule'} · {d.shop.profile.name}
        </span>
        <h1>{dateLabel(day)}</h1>
        <p>
          {clock(d.now)}　·　{zoneLabel()} {words('time')}
        </p>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <button className="btn secondary small" onClick={() => setDay(d.today)}>
          {words('Today')}
        </button>
        <button
          aria-label={words('Previous day')}
          className="icon"
          onClick={() => setDay(addDay(day, -1))}
        >
          <ArrowLeft size={20} />
        </button>
        <button aria-label={words('Next day')} className="icon" onClick={() => setDay(addDay(day, 1))}>
          <Arrow />
        </button>
        <input
          className="fit"
          aria-label={words('Schedule date')}
          type="date"
          value={day}
          onChange={(e) => e.target.value && setDay(e.target.value)}
        />
      </div>
    </div>
  )
  const row = (v: Visit) => (
    <button
      key={v.id}
      className={'visit-row ' + (focus === v.id ? 'selected' : '')}
      onClick={() => open(v.id)}
    >
      <span className="visit-time">{clock(v.starts_at)}</span>
      <b className="visit-name">{v.name}</b>
      <span className="visit-barber">{v.assigned || 'Unassigned'}</span>
      <span className="visit-chair">{d.chairs.find((c) => c.id === v.chair)?.name}</span>
      <span className={'badge visit-status ' + (v.state === 'confirmed' ? 'green' : '')}>
        {words(stateName(v))}
      </span>
      {v.state === 'confirmed' && lateMinutes(v.starts_at, v.attendance, d.now) > 0 && (
        <strong className="danger">
          {lateMinutes(v.starts_at, v.attendance, d.now)} {words('min late')}
        </strong>
      )}
      {v.attendance === 'in-service' && Date.parse(v.ends_at) < d.now && (
        <strong className="danger">{words('Overrun')}</strong>
      )}
    </button>
  )
  return (
    <div className={'workspace ' + (focus ? '' : 'wide')}>
      <section className="stack">
        {heading}
        {d.role === 'owner' && <PinnedTools key={d.uid} uid={d.uid} />}
        {barber && day === d.today && (
          <section className="panel stack smallgap" aria-label={words('My chair')}>
            <div className="row flex-wrap">
              <h2>{words('My chair')}</h2>
              <strong>
                {own.length} {words('remaining today')}
              </strong>
            </div>
            {current ? (
              <>
                <p>
                  {clock(current.starts_at)} · <b>{current.name}</b> · {current.title} ·{' '}
                  {words(stateName(current))}
                </p>
                <button className="btn self-start" onClick={() => open(current.id)}>
                  {words('Open service controls')}
                </button>
              </>
            ) : (
              <p>{words('No more confirmed visits today.')}</p>
            )}
          </section>
        )}
        {d.role === 'owner' && (
          <div className="flex gap-3 flex-wrap items-center">
            <button
              className="btn secondary small"
              aria-pressed={essentials}
              onClick={() => {
                toggle(false)
                setSimple(!essentials)
                try {
                  localStorage.setItem(preference, essentials ? 'off' : 'on')
                } catch {}
              }}
            >
              {words('Essentials only')}
            </button>
            {essentials && (
              <small>{words('Turn off to see summaries, calendar views and advanced tools.')}</small>
            )}
          </div>
        )}
        {!essentials && (!barber || day !== d.today) && (
          <DayOverview
            key={d.uid + d.role}
            visits={scoped}
            now={d.now}
            owner={d.role === 'owner' ? d.uid : undefined}
          />
        )}
        {d.paused && (
          <p className="alert" role="status">
            {words('Closed for new bookings on')} {dateLabel(day)}
            {words('. Review existing visits.')}
          </p>
        )}
        {day === d.today && d.notices && (
          <ShiftTools>
            {d.role === 'owner' && <FirstDay key={d.uid} uid={d.uid} />}
            <Briefing d={d} />
            <DayCenter d={d} />
            <Handover d={d} refresh={refresh} />
            <ClosingChecklist d={d} />
          </ShiftTools>
        )}
        <section className="agenda-card panel stack" id="agenda">
          <div className="row flex-wrap">
            <h3>{words('Daily agenda')}</h3>
            {day === d.today && !barber && (
              <button
                className="btn secondary small"
                aria-pressed={desk}
                onClick={() => {
                  express(!desk)
                  showNoShows(false)
                  toggle(false)
                  setFilter('')
                  select('')
                }}
              >
                {words('Express desk')}
              </button>
            )}
            <button className="btn small" onClick={() => open('walk')}>
              {words('Add a walk-in')}
            </button>
          </div>
          {desk ? (
            <DeskQueue
              rows={d.visits}
              unpaid={d.closing?.unpaid ?? []}
              day={day}
              open={open}
              refresh={refresh}
            />
          ) : (
            <>
              <div className="row">
                {!barber && (
                  <select
                    aria-label={words('Filter by barber')}
                    className="fit"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value)
                      select('')
                    }}
                  >
                    <option value="">{words('All barbers')}</option>
                    {team.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  className="link"
                  aria-pressed={noShowsOnly}
                  onClick={() => {
                    showNoShows(!noShowsOnly)
                    toggle(false)
                    select('')
                  }}
                >
                  {noShowsOnly
                    ? 'Show all visits'
                    : 'No-shows · ' + scoped.filter((v) => v.state === 'no-show').length}
                </button>
                {!barber && !essentials && (
                  <button
                    className="link column-toggle"
                    onClick={() => {
                      toggle(!columns)
                      showNoShows(false)
                    }}
                  >
                    {columns ? words('Agenda view') : words('Visual calendar')}
                  </button>
                )}
              </div>
              <div className="agenda-summary" aria-label="Agenda summary">
                <span>
                  <b>{visits.length}</b> {words('visits')}
                </span>
                <span>
                  <b>{visits.filter((v) => v.attendance === 'in-service').length}</b>{' '}
                  {words('in service')}
                </span>
                <span>
                  <b>{visits.filter((v) => v.attendance === 'scheduled').length}</b> {words('scheduled')}
                </span>
              </div>
              {!essentials && <DailyOperations visits={scoped} owner={d.role === 'owner'} />}
              {columns ? (
                <VisualCalendar
                  refresh={refresh}
                  key={day}
                  d={d}
                  day={day}
                  team={team.filter((m) => !filter || m.id === filter)}
                  visits={visits}
                  open={open}
                />
              ) : visits.length === 0 ? (
                <Empty title={noShowsOnly ? 'All caught up' : 'Open schedule'}>
                  <p>
                    {noShowsOnly
                      ? 'No no-shows recorded for this date.'
                      : 'No visits on this schedule. Add a walk-in or choose another day.'}
                  </p>
                  {noShowsOnly ? (
                    <button className="link self-start" onClick={() => showNoShows(false)}>
                      {words('Return to daily agenda')}
                    </button>
                  ) : (
                    day !== d.today && (
                      <button className="link self-start" onClick={() => setDay(d.today)}>
                        {words('Back to today')}
                      </button>
                    )
                  )}
                  {filter && (
                    <button className="link self-start" onClick={() => setFilter('')}>
                      {words('Show all barbers')}
                    </button>
                  )}
                </Empty>
              ) : (
                <div>
                  <div className="visit-row labels">
                    {['Time', 'Customer', 'Barber', 'Chair', 'Status'].map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                  {visits.map(row)}
                </div>
              )}
            </>
          )}
        </section>
        <div className="calendar-tools" id="booking-controls">
          {d.role === 'owner' ? (
            <OnlinePause
              key={String(d.shop.online_paused)}
              paused={!!d.shop.online_paused}
              refresh={refresh}
            />
          ) : (
            d.shop.online_paused && (
              <p role="status">{words('Online bookings paused. Walk-ins still available.')}</p>
            )
          )}
          {!essentials && d.role === 'owner' && day >= d.today && day <= addDay(d.today, 60) && (
            <Disruptions
              key={day + String(d.paused)}
              d={d}
              day={day}
              refresh={refresh}
              open={(id) => {
                setFilter('')
                showNoShows(false)
                open(id)
              }}
            />
          )}

          {!essentials && d.role === 'owner' && <Devices />}
          <Access />
        </div>
        <ShopFloor
          d={d}
          refresh={refresh}
          open={(id) => {
            setFilter('')
            showNoShows(false)
            setDay(d.today)
            open(id)
          }}
        />
      </section>
      {focus &&
        (mobile ? (
          <Dialog title={focus === 'walk' ? 'Add a walk-in' : 'Visit details'} close={() => select('')}>
            <div className="stack">{panel}</div>
          </Dialog>
        ) : (
          <aside className="stack">
            <div className="row">
              <h2>{focus === 'walk' ? words('Add a walk-in') : words('Visit details')}</h2>
              <button className="icon" aria-label={words('Close panel')} onClick={() => select('')}>
                <X size={22} />
              </button>
            </div>
            {panel}
          </aside>
        ))}
    </div>
  )
}
function Walk({ d, day, refresh, ticket }: Props & { day: string; ticket: boolean }) {
  const words = useWords()

  const services =
    d.role === 'barber'
      ? d.services.filter((s) => d.team.find((m) => m.id === d.uid)?.skills.includes(s.id))
      : d.services
  const [service, choose] = useState(services[0]?.id),
    [barber, set] = useState(d.role === 'barber' ? d.uid : ''),
    [source, setSource] = useState('walk-in'),
    [arrived, setArrived] = useState(true),
    [time, pick] = useState(''),
    a = useAction(),
    [key] = useState(() => crypto.randomUUID())
  const l = useLoad<{
    times: string[]
    closed: boolean
    suggestion?: { time: string; barber: string; chair: string }
  }>('slots', { walk: true, service, barber, day }, 20000, !!service)
  const times = l.data?.times || [],
    start = times.includes(time) ? time : times[0],
    s = services.find((x) => x.id === service)
  if (!s)
    return (
      <p className="info">
        {words(
          'No walk-in services are available. Ask the owner to check services and barber assignments.',
        )}
      </p>
    )
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const body = Object.fromEntries(new FormData(e.currentTarget))
        void a.run(async () => {
          await api('walk', {
            ...body,
            currency: d.shop.profile.currency,
            zone: d.shop.profile.zone,
            barber,
            service,
            time: start,
            key,
            arrived: source === 'walk-in' && day === d.today && arrived,
          })
          await refresh()
        })
      }}
    >
      <p>{dateLabel(day)}</p>
      {d.role === 'owner' && (
        <button
          className="link"
          type="button"
          onClick={(e) => {
            const form = e.currentTarget.form!
            const phone = new FormData(form).get('phone')
            void a.run(async () => {
              if (!phone) throw Error('Enter a phone number first.')
              const result = await api<{ name: string }>('business-data', { operation: 'lookup', phone })
              if (new FormData(form).get('phone') === phone)
                (form.elements.namedItem('name') as HTMLInputElement).value = result.name
            })
          }}
        >
          {words('Find imported name by phone')}
        </button>
      )}
      <label>
        {s?.chair === 'kids' ? 'Guardian name' : words('First name or nickname')}
        <input
          required
          name="name"
          maxLength={80}
          defaultValue={ticket && s.chair === 'adult' ? 'Walk-in ' + key.slice(0, 4).toUpperCase() : ''}
        />
      </label>
      {source === 'walk-in' && s.chair === 'adult' && (
        <button
          type="button"
          className="link self-start"
          onClick={(e) => {
            const field = e.currentTarget.form!.elements.namedItem('name') as HTMLInputElement
            if (!field.value.trim()) field.value = 'Walk-in ' + key.slice(0, 4).toUpperCase()
            field.focus()
            field.select()
          }}
        >
          {words('Use a ticket number instead of a name')}
        </button>
      )}
      <label>
        {words('Phone (optional)')}
        <input type="tel" name="phone" />
      </label>
      <label>
        {words('Source')}
        <select
          name="source"
          value={source}
          onChange={(e) => {
            const field = e.target.form!.elements.namedItem('name') as HTMLInputElement
            if (/^Walk-in [0-9A-F]{4}$/.test(field.value)) field.value = ''
            setSource(e.target.value)
          }}
        >
          <option value="walk-in">Walk-in</option>
          <option value="phone">{words('Phone')}</option>
          <option value="facebook">Facebook</option>
        </select>
      </label>
      {source === 'walk-in' && day === d.today && (
        <label className="check">
          <input type="checkbox" checked={arrived} onChange={(e) => setArrived(e.target.checked)} />
          {words('Customer has arrived')}
        </label>
      )}
      <label>
        {words('Haircut')}
        <select
          value={service}
          onChange={(e) => {
            const field = e.target.form!.elements.namedItem('name') as HTMLInputElement
            if (/^Walk-in [0-9A-F]{4}$/.test(field.value)) field.value = ''
            choose(e.target.value)
            pick('')
            if (d.role !== 'barber') set('')
          }}
        >
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.duration} min · {money(s.price)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {words('Barber')}
        <select
          disabled={d.role === 'barber'}
          value={barber}
          onChange={(e) => {
            set(e.target.value)
            pick('')
          }}
        >
          {d.role !== 'barber' && <option value="">{words('Any available barber')}</option>}
          {d.team
            .filter((m) => m.skills.includes(service))
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </select>
      </label>
      {!l.data ? (
        <LoadState {...l} />
      ) : start && s ? (
        <>
          <label>
            {words('Earliest available time')}
            <select value={start} onChange={(e) => pick(e.target.value)}>
              {times.map((t) => (
                <option key={t} value={t}>
                  {clock(t)}
                </option>
              ))}
            </select>
          </label>
          {l.data.suggestion?.time === start && (
            <p className="info" role="status">
              {words('Suggested ·')} {l.data.suggestion.barber} {words('on')} {l.data.suggestion.chair}
              {words('. Availability is checked again when you save.')}
            </p>
          )}
          <div className="success">
            <b>
              {clock(start)} – {clock(Date.parse(start) + s.duration * minute)}
            </b>
            <br />
            {s.chair === 'kids' ? words('Kids’') : words('Adult')} {words('chair')}
          </div>
        </>
      ) : (
        <p className="info">
          {l.data.closed ? 'Shop closed.' : 'No available times. Try another date or barber.'}
        </p>
      )}
      {a.feedback}
      <button disabled={a.busy || !start} className="btn">
        {words('Add to calendar')} <Arrow />
      </button>
    </form>
  )
}
export function Contact({ d, v, refresh }: Props & { v: Visit }) {
  const words = useWords()

  const [preference, setPreference] = useState(''),
    [phone, set] = useState<string>(),
    [replacement, replace] = useState(''),
    [verified, verify] = useState(false),
    a = useAction()
  return (
    <div className="stack smallgap">
      {phone === undefined ? (
        <button
          className="link"
          onClick={() =>
            a.run(async () => {
              const x = await api<{ phone: string; preference: string }>('contact', { id: v.id })
              set(x.phone)
              setPreference(x.preference)
            })
          }
        >
          {words('Show customer contact')}
        </button>
      ) : phone ? (
        <>
          <p>
            {words('Preferred contact ·')} {preference}
          </p>
          <a className="link" href={'tel:' + phone}>
            {phone}
          </a>
          <button
            className="btn secondary"
            onClick={() =>
              a.run(async () => {
                await api('reached', { id: v.id })
                await refresh()
              })
            }
          >
            {words('Record customer reached')}
          </button>
        </>
      ) : (
        <p>{words('No phone recorded.')}</p>
      )}
      {v.contacted_at && (
        <p>
          {words('Reached')} {dateLabel(v.contacted_at, true)} · {clock(v.contacted_at)}
        </p>
      )}
      {d.role === 'owner' && phone && (
        <details>
          <summary>{words('Replace private link')}</summary>
          <div className="stack">
            <label className="check">
              <input type="checkbox" checked={verified} onChange={(e) => verify(e.target.checked)} />
              {words('I verified identity via the original contact.')}
            </label>
            <button
              className="btn secondary"
              disabled={!verified || a.busy}
              onClick={() =>
                a.run(async () => {
                  const { token } = await api<{ token: string }>('replace', {
                    id: v.id,
                    verified,
                    key: crypto.randomUUID(),
                  })
                  replace(location.origin + '/bookings#' + token)
                })
              }
            >
              {words('Revoke old link and replace')}
            </button>
            {replacement && <Copy value={replacement} />}
          </div>
        </details>
      )}
      {a.feedback}
    </div>
  )
}
function ServiceHistory({ id }: { id: string }) {
  const words = useWords()

  const [open, toggle] = useState(false)
  const history = useLoad<{ visits: Pick<Visit, 'starts_at' | 'title' | 'assigned' | 'preference'>[] }>(
    'visit-history',
    { id },
    0,
    open,
  )
  return (
    <details className="info" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{words('Previous haircuts')}</summary>
      {open &&
        (history.error || !history.data ? (
          <LoadState {...history} />
        ) : history.data.visits.length ? (
          history.data.visits.map((row, i) => (
            <p key={i} className="mt-2">
              {dateLabel(row.starts_at, true)} · {row.title} · {row.assigned}
              {row.preference && ' · Requested ' + row.preference}
            </p>
          ))
        ) : (
          <p>{words('No earlier completed visits visible to you.')}</p>
        ))}
    </details>
  )
}
function Opening({ id }: { id: string }) {
  const words = useWords()

  type Match = { name: string; service: string; id: string; expires_at?: string }
  const l = useLoad<{ active?: Match; candidate?: Match }>('opening', { id }, 30000)
  const action = useAction()
  if (!l.data || l.error) return <LoadState {...l} />
  const { active, candidate } = l.data
  return (
    <section className="panel stack smallgap">
      <b>{words('Waitlist match')}</b>
      {active ? (
        <p>
          {active.name || 'Guest'} · {active.service} {words('· offered until')}{' '}
          {clock(active.expires_at!)}
        </p>
      ) : candidate ? (
        <>
          <p>
            {words('Next in line ·')} {candidate.name || 'Guest'} · {candidate.service}
          </p>
          <button
            className="btn"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api('opening', { id, entry: candidate.id })
                await l.refresh()
              })
            }
          >
            {words('Offer this opening')}
          </button>
        </>
      ) : (
        <p>{words('No eligible match for this time.')}</p>
      )}
      {action.feedback}
    </section>
  )
}
function VisitPanel({ v, d, refresh }: Props & { v: Visit }) {
  const words = useWords()

  const followUp = d.followUp?.find((row) => row.id === v.id)
  const [reason, set] = useState(''),
    [dialog, show] = useState(''),
    [note, text] = useState(v.note || ''),
    a = useAction()
  const next = (
    { scheduled: 'checked-in', 'checked-in': 'in-service', 'in-service': 'completed' } as Record<
      string,
      string
    >
  )[v.attendance]
  const act = (action: string, extra: object = {}) =>
    a.run(async () => {
      await api(action, { id: v.id, ...extra })
      show('')
      await refresh()
    }, 'Visit updated.')
  return (
    <>
      <h3>
        {v.name} · {v.code}
      </h3>
      <p>
        {v.title}
        <br />
        {clock(v.starts_at)} – {clock(v.ends_at)} · {v.assigned}
        <br />
        {v.source} · {words(stateName(v))}
        {v.balance_method && ' · ' + v.balance_method}
      </p>
      {followUp && (
        <p className="info">
          <strong>
            {words('Confirm attendance')} · {followUp.missed}
          </strong>{' '}
          {words('missed visits in 90 days. Consider a courtesy reminder. The booking stays confirmed.')}
        </p>
      )}
      {v.state === 'cancelled' && d.role !== 'barber' && Date.parse(v.starts_at) > d.now && (
        <Opening id={v.id} />
      )}
      {v.state === 'no-show' && (
        <div className="info stack smallgap">
          <b>{words('No-show record')}</b>
          {v.no_show_at && (
            <span>
              {words('Marked')} {dateLabel(v.no_show_at, true)} {words('at')} {clock(v.no_show_at)}
            </span>
          )}
          {v.no_show_reason && <span>{v.no_show_reason}</span>}
        </div>
      )}
      {v.state === 'confirmed' && (
        <>
          {v.attendance === 'completed' && d.role !== 'barber' && (
            <CheckoutLink id={v.id} day={dayOf(v.starts_at, d.shop.profile.zone)} />
          )}
          {v.linked && <ServiceHistory id={v.id} />}
          {v.linked &&
            v.state === 'confirmed' &&
            v.attendance !== 'completed' &&
            Math.abs(Date.parse(v.starts_at) - d.now) < 86400000 &&
            v.barber === d.uid && <PassportPanel visit={v.id} />}
          {lateMinutes(v.starts_at, v.attendance, d.now) > 0 && (
            <p className="alert">
              {words('Arrival is')} {lateMinutes(v.starts_at, v.attendance, d.now)}{' '}
              {words('minutes late. Check with the guest before changing the visit.')}
            </p>
          )}
          {v.attendance === 'in-service' && (
            <div className="info stack smallgap">
              <b>{words('Service timer')}</b>
              <ServiceTimer started={v.service_started_at} planned={v.duration} />
            </div>
          )}
          {v.proposed_at && d.role !== 'barber' && (
            <div className="info stack smallgap">
              <b>{words('Change awaiting customer agreement')}</b>
              <span>
                {dateLabel(v.proposed_at, true)} · {clock(v.proposed_at)} · {v.proposal || 'Any barber'}
              </span>
              <button
                className="link self-start"
                disabled={a.busy}
                onClick={() => act('withdraw-proposal')}
              >
                {words('Withdraw proposal')}
              </button>
            </div>
          )}
          {next && dayOf(v.starts_at, d.shop.profile.zone) > d.today ? (
            <p className="caption">{words('Attendance opens on the appointment day.')}</p>
          ) : (
            next && (
              <button
                className="btn"
                disabled={a.busy}
                onClick={() => act('attendance', { status: next })}
              >
                {next === 'checked-in'
                  ? words('Check in')
                  : next === 'in-service'
                    ? words('Start service')
                    : words('Complete visit')}
              </button>
            )
          )}
          <label>
            {words('Internal notes')}
            <textarea maxLength={1000} value={note} onChange={(e) => text(e.target.value)} />
          </label>
          <button className="btn secondary" onClick={() => act('notes', { note })}>
            {words('Save notes')}
          </button>
          {d.role !== 'barber' && v.attendance === 'scheduled' && (
            <button className="link" onClick={() => show('propose')}>
              {words('Propose another time')}
            </button>
          )}
          {['scheduled', 'checked-in'].includes(v.attendance) && (
            <button className="link danger" onClick={() => show('cancel')}>
              {words('Cancel visit')}
            </button>
          )}
          {v.attendance === 'scheduled' && d.now >= Date.parse(v.starts_at) && (
            <button className="link" onClick={() => show('no-show')}>
              {words('Mark no-show')}
            </button>
          )}
        </>
      )}
      {d.role !== 'barber' && <Contact d={d} v={v} refresh={refresh} />}
      {a.feedback}
      {dialog && (
        <Dialog
          title={
            dialog === 'propose'
              ? 'Propose a change'
              : dialog === 'cancel'
                ? 'Cancel visit?'
                : 'Mark as a no-show?'
          }
          close={() => show('')}
        >
          {dialog === 'propose' ? (
            <Move
              c={d}
              v={v}
              propose
              done={async () => {
                show('')
                await refresh()
              }}
            />
          ) : (
            <div className="stack">
              <label>
                {words('Decision note')}
                <input value={reason} onChange={(e) => set(e.target.value)} />
              </label>
              <button
                className="btn"
                disabled={!reason || a.busy}
                onClick={() => act(dialog, { reason })}
              >
                {words('Confirm decision')}
              </button>
              {a.feedback}
            </div>
          )}
        </Dialog>
      )}
    </>
  )
}
function Queue({ d, refresh }: Props) {
  const words = useWords()

  const mobile = useCompactStaff()
  const [id, select] = useState(selectedVisit),
    [filter, setFilter] = useState('all'),
    visible = d.visits.filter((v) =>
      filter === 'all' ? true : filter === 'payment' ? v.state !== 'request' : v.state === 'request',
    ),
    selected = visible.find((v) => v.id === id),
    v = selected || visible[0]
  const timing = (v: Visit) =>
    v.state === 'review' ? reviewTiming(v.submitted_at, d.now, d.shop.review) : null
  const overdue = (v: Visit) => Boolean(timing(v)?.overdue)
  const n = d.visits.filter(overdue).length
  return (
    <div className="workspace">
      <section className="stack">
        <h1>{words('Review requests')}</h1>
        <p>{words('Verify deposits first, then review unpaid requests in order.')}</p>
        <p className="caption">
          {words('Payment review target ·')} {d.shop.review} {words('minutes')}
        </p>
        {!!n && (
          <div className="alert" role="alert">
            {n} {words('overdue payment')} {n === 1 ? 'review' : 'reviews'}{' '}
            {words('· Owner attention required')}
          </div>
        )}
        {d.role === 'owner' && <Lookup d={d} refresh={refresh} />}
        <div className="queue-filters" aria-label={words('Filter requests')}>
          {[
            ['all', 'All', d.visits.length],
            ['payment', 'Payments', d.visits.filter((x) => x.state !== 'request').length],
            ['request', 'Requests', d.visits.filter((x) => x.state === 'request').length],
          ].map(([key, label, count]) => (
            <button
              key={key}
              className="btn secondary small"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(String(key))
                select('')
              }}
            >
              {label} · {count}
            </button>
          ))}
        </div>
        {!v && (
          <Empty title={filter === 'all' ? 'You’re up to date' : 'No items in this view'}>
            {filter === 'all' ? (
              <p>{words('New requests and deposits will appear here.')}</p>
            ) : (
              <button className="link" onClick={() => setFilter('all')}>
                {words('See all requests')}
              </button>
            )}
          </Empty>
        )}
        {['GCash priority', 'Payment exceptions', 'Awaiting approval'].map((group, i) => {
          const rows = visible.filter((x) =>
            i === 0
              ? x.state === 'review'
              : i === 2
                ? x.state === 'request'
                : !['review', 'request'].includes(x.state),
          )
          return (
            rows.length > 0 && (
              <div className="queue" key={group}>
                <div className="eyebrow">{group}</div>
                {rows.map((x) => (
                  <button
                    key={x.id}
                    className={'queue-row ' + (x.id === v?.id ? 'selected' : '')}
                    onClick={() => select(x.id)}
                  >
                    <span>
                      <b>{x.name}</b>
                      <span>
                        {x.title} · {dateLabel(x.starts_at, true)} {words('at')} {clock(x.starts_at)}
                      </span>
                      <span className="caption">
                        {x.kind === 'kids' ? words('Kids’') : words('Adult')} {words('chair ·')}{' '}
                        {x.preference || 'Any barber'}
                      </span>
                      {timing(x) && (
                        <span className="caption">
                          {words('Waiting')} {timing(x)!.elapsed} min ·{' '}
                          {timing(x)!.overdue
                            ? 'Over target'
                            : 'Due in ' + timing(x)!.remaining + ' min'}
                        </span>
                      )}
                    </span>
                    <span className="badge">
                      {overdue(x)
                        ? 'Overdue'
                        : x.problem
                          ? 'Payment issue'
                          : i === 0
                            ? 'Verify deposit'
                            : words('Review')}
                    </span>
                  </button>
                ))}
              </div>
            )
          )
        })}
      </section>
      {mobile ? (
        selected && (
          <Dialog title="Request details" close={() => select('')}>
            <div className="stack">
              <Decision key={selected.id} v={selected} d={d} refresh={refresh} />
            </div>
          </Dialog>
        )
      ) : (
        <aside className="stack">
          {v ? (
            <Decision key={v.id} v={v} d={d} refresh={refresh} />
          ) : (
            <h2>{words('No outstanding requests')}</h2>
          )}
        </aside>
      )}
    </div>
  )
}
function Decision({ d, v, refresh }: Props & { v: Visit }) {
  const words = useWords()

  const a = useAction(),
    [reason, set] = useState(''),
    [refundState, setRefundState] = useState('processing'),
    [refundAmount, setRefundAmount] = useState(
      String(v.refund_amount ? v.refund_amount / 100 : v.credit / 100),
    ),
    [category, setCategory] = useState<(typeof issueTypes)[number]>(
      issueTypes.find((type) => type === v.case_category) || 'other',
    ),
    [propose, show] = useState(false),
    [record, reveal] = useState<{ reference: string; amount: number; received: string }>()
  const act = (action: string, extra: object = {}) =>
    a.run(async () => {
      await api(action, { id: v.id, ...extra })
      await refresh()
    }, 'Decision recorded.')
  const review = v.state === 'review',
    request = v.state === 'request'
  return (
    <>
      <h2>{review ? 'Verify a GCash deposit' : request ? 'Review request' : 'Payment follow-up'}</h2>
      <p>
        <b>
          {v.name}　/　{v.code}
        </b>
      </p>
      <p>
        {dateLabel(v.starts_at)} · {clock(v.starts_at)}
        <br />
        {v.preference || 'Any available barber'}
      </p>
      <div className="row">
        <span>{v.title}</span>
        <b>{money(v.price)}</b>
      </div>
      {v.problem && <div className="alert">{v.problem}</div>}
      {v.problem && v.case_category && v.case_category !== 'other' && (
        <p className="caption">
          {words('Category ·')}{' '}
          {issueGuidance[issueTypes.find((type) => type === v.case_category) || 'other'].label}
        </p>
      )}
      {review && (
        <>
          {reviewTiming(v.submitted_at, d.now, d.shop.review) && (
            <p className="info">
              {words('Reported')} {dateLabel(v.submitted_at, true)} {words('at')} {clock(v.submitted_at)}{' '}
              · {reviewTiming(v.submitted_at, d.now, d.shop.review)!.elapsed} {words('min waiting')}
            </p>
          )}
          <div className="row">
            <b>{words('Deposit to verify')}</b>
            <b className="text-bronze">{money(v.deposit)}</b>
          </div>
          <div className="row">
            <span>{words('Due after verification')}</span>
            <b>{money(v.price - v.deposit)}</b>
          </div>
        </>
      )}
      {v.claim && (
        <>
          <hr />
          <div className="row flex-wrap">
            <b>
              {words('Reference')} {record ? record.reference : 'ending in ' + v.ending}
            </b>
            {!record && (
              <button
                className="link"
                onClick={() => a.run(async () => reveal(await api('reference', { id: v.id })))}
              >
                {words('Show full reference')}
              </button>
            )}
          </div>
          {record && d.shop.demo && (
            <div className="info">
              {words('Simulated ledger ·')}{' '}
              {record.received
                ? 'Successful · ' +
                  money(record.amount) +
                  ' · ' +
                  localField(record.received).replace('T', ' ')
                : 'No incoming payment'}
            </div>
          )}
        </>
      )}
      {review && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            void act('verify', {
              amount: Math.round(Number(f.get('amount')) * 100),
              reference: f.get('reference'),
              received: shopInstant(String(f.get('received'))),
              matched: f.has('matched'),
            })
          }}
        >
          <p>{words('Match the successful incoming transaction in the shop’s GCash records.')}</p>
          <div className="fields">
            <label>
              {words('Reference')}
              <input required name="reference" />
            </label>
            <label>
              {words('Amount (₱)')}
              <input type="number" step=".01" min=".01" name="amount" required />
            </label>
          </div>
          <label>
            {words('Received in')} {zoneLabel()}
            <input type="datetime-local" required name="received" />
          </label>
          <label className="check">
            <input type="checkbox" name="matched" required />
            {words('I verified the amount, reference and time in GCash.')}
          </label>
          <button className="btn" disabled={a.busy}>
            {words('Verify & confirm booking')} <Arrow />
          </button>
        </form>
      )}
      {request && !v.proposed_at && (
        <button disabled={a.busy} className="btn" onClick={() => act('approve')}>
          {words('Approve request')} <Arrow />
        </button>
      )}
      {(request || (v.state === 'expired' && v.claim === 'exception')) && (
        <button className="btn secondary" onClick={() => show(true)}>
          {words('Propose another time')}
        </button>
      )}
      {v.proposed_at && (
        <div className="info stack smallgap">
          <p>
            {words('Awaiting customer agreement for')} {dateLabel(v.proposed_at, true)} {words('at')}{' '}
            {clock(v.proposed_at)}.
          </p>
          <button className="link self-start" disabled={a.busy} onClick={() => act('withdraw-proposal')}>
            {words('Withdraw proposal')}
          </button>
        </div>
      )}
      {a.feedback}
      <label>
        {request ? 'Reason for declining' : 'Decision or refund follow-up'}
        <textarea value={reason} onChange={(e) => set(e.target.value)} maxLength={500} />
      </label>
      {!request && !v.credit && ['checking', 'exception'].includes(v.claim) && (
        <div className="stack smallgap">
          <label>
            {words('Payment issue type')}
            <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
              {issueTypes
                .filter((type) => type !== 'refund')
                .map((type) => (
                  <option key={type} value={type}>
                    {issueGuidance[type].label}
                  </option>
                ))}
            </select>
          </label>
          <p className="caption">{issueGuidance[category].next}</p>
        </div>
      )}
      {d.role === 'owner' && v.credit > 0 && v.problem && !review && (
        <div className="panel stack smallgap">
          <h3>{words('Record refund progress')}</h3>
          <p className="caption">{words('Record the shop’s action here after handling it in GCash.')}</p>
          <label>
            {words('Refund status')}
            <select value={refundState} onChange={(e) => setRefundState(e.target.value)}>
              <option value="processing">{words('Processing')}</option>
              <option value="refunded">{words('Refunded')}</option>
              <option value="no-refund">{words('No refund')}</option>
            </select>
          </label>
          {refundState !== 'no-refund' && (
            <label>
              {words('Refund amount (₱)')}
              <input
                type="number"
                min=".01"
                max={v.credit / 100}
                step=".01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
              />
            </label>
          )}
          <button
            className="btn"
            disabled={a.busy || !reason.trim()}
            onClick={() =>
              act('refund', {
                status: refundState,
                amount: refundState === 'no-refund' ? 0 : Math.round(Number(refundAmount) * 100),
                reason,
              })
            }
          >
            {words('Save refund status')}
          </button>
        </div>
      )}
      {request ? (
        <button
          disabled={!reason.trim() || a.busy}
          className="btn secondary"
          onClick={() => act('decline', { reason })}
        >
          {words('Decline with reason')}
        </button>
      ) : (
        <>
          {['checking', 'exception'].includes(v.claim) && (
            <>
              <button
                disabled={!reason.trim() || a.busy}
                className="btn secondary"
                onClick={() => act('flag', { reason, category })}
              >
                {words('Flag a payment issue')}
              </button>
              <button
                disabled={!reason.trim() || a.busy}
                className="link danger"
                onClick={() => act('release', { reason, category })}
              >
                {words('Release unverified claim for follow-up')}
              </button>
            </>
          )}
          {d.role === 'owner' && v.problem && !review && !v.credit && (
            <button
              className="btn"
              disabled={!reason.trim() || a.busy}
              onClick={() => act('resolve', { reason })}
            >
              {words('Record resolution and close case')}
            </button>
          )}
        </>
      )}
      <Contact v={v} d={d} refresh={refresh} />
      {propose && (
        <Dialog title={words('Propose another time')} close={() => show(false)}>
          <Move
            v={v}
            c={d}
            propose
            done={async () => {
              show(false)
              await refresh()
            }}
          />
        </Dialog>
      )}
    </>
  )
}

function Lookup({ d, refresh }: Props) {
  const words = useWords()

  const [visit, show] = useState<Visit>(),
    a = useAction()
  return (
    <details className="recovery">
      <summary>{words('Recover a customer’s private link')}</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const code = new FormData(e.currentTarget).get('code')
          show(undefined)
          void a.run(async () => show(await api<Visit>('lookup', { code })))
        }}
      >
        <label>
          {words('Booking reference')}
          <input name="code" required maxLength={12} />
        </label>
        <button className="btn secondary">{words('Find visit')}</button>
        {a.feedback}
      </form>
      {visit && (
        <div className="stack mt-4">
          <strong>
            {visit.name} · {dateLabel(visit.starts_at, true)} · {clock(visit.starts_at)}
          </strong>
          <Contact key={visit.id} v={visit} d={d} refresh={refresh} />
        </div>
      )}
    </details>
  )
}
