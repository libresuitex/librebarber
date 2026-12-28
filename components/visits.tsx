'use client'
import { useWords } from '@/components/words'
import { ReturnReminder } from './return-reminder'

import { startDesk } from './desk-lock'
import dynamic from 'next/dynamic'
const PushSettings = dynamic(() => import('./push-settings').then((m) => m.PushSettings))
const Privacy = dynamic(() => import('./privacy').then((m) => m.Privacy))
const Access = dynamic(() => import('./access').then((m) => m.Access))

import { zoneLabel } from '@/lib/business'
import { hasDirections } from '@/lib/model'
import { labels } from '@/lib/language'
import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check } from '@phosphor-icons/react/dist/ssr/Check'
import { Clock } from '@phosphor-icons/react/dist/ssr/Clock'
import {
  dayOf,
  midnight,
  calendar,
  googleCalendar,
  clock,
  dateLabel,
  maps,
  minute,
  money,
  stateName,
  type Catalog,
  type Visit,
} from '@/lib/model'
import { Move } from './booking'
import { paymentProgress } from '@/lib/payment'
import { WaitlistEntries } from './waitlist'
import { PaymentGuide } from './payment-guide'
import { api, Copy, Dialog, Feedback, LoadState, Shell, useAction, useLoad, message } from './ui'
export type Mine = { visits: Visit[]; guestId?: string; privateToken?: string; now: number }
const PassportPanel = dynamic(() => import('./customers').then((m) => m.PassportPanel))
export function Bookings() {
  const words = useWords()

  const [ready, start] = useState(false),
    [error, fail] = useState(''),
    once = useRef(false)
  const l = useLoad<Catalog>('catalog')
  useEffect(() => {
    if (once.current) return
    once.current = true
    const token = location.hash.slice(1)
    if (!token) {
      start(true)
      return
    }
    api('exchange', { token })
      .then(() => {
        history.replaceState(null, '', '/bookings')
        start(true)
      })
      .catch((e) => fail(message(e)))
  }, [])
  return (
    <Shell narrow>
      {error ? (
        <>
          <Feedback error={error} retry={() => location.reload()} />
          <p>
            {words(
              'Open the original private link or contact the shop to verify your details and replace it.',
            )}
          </p>
          {l.data && (
            <a className="link" href={l.data.shop.facebook}>
              {words('Contact the shop')}
            </a>
          )}
        </>
      ) : ready && l.data ? (
        <History c={l.data} />
      ) : (
        <LoadState {...l} />
      )}
    </Shell>
  )
}
function HistoryList({ compact, children }: { compact: boolean; children: React.ReactNode }) {
  return compact ? (
    <details className="stack" open>
      {children}
    </details>
  ) : (
    <>{children}</>
  )
}
function AccountSummary({ c, visits, now }: { c: Catalog; visits: Visit[]; now: number }) {
  const words = useWords()

  const [favorite] = useState(() => {
    try {
      return localStorage.getItem('librebarber:favorite:' + (c.uid || 'guest'))
    } catch {
      return null
    }
  })
  const barber = c.team.find((m) => m.id === favorite)
  const next = visits
    .filter(
      (v) => v.state === 'confirmed' && v.attendance === 'scheduled' && Date.parse(v.starts_at) >= now,
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0]
  const cuts = visits.filter((v) => v.attendance === 'completed')
  const usual = c.services
    .map((service) => ({ service, count: cuts.filter((v) => v.service === service.id).length }))
    .sort((a, b) => b.count - a.count)[0]
  return (
    <section className="panel stack smallgap" aria-label={words('Your appointments')}>
      <h2>{c.profile?.name ? 'Welcome, ' + c.profile.name : words('Your appointments')}</h2>
      {next ? (
        <a className="info stack smallgap" href={'/bookings?visit=' + next.id}>
          <b>
            {words('Next visit ·')} {dateLabel(next.starts_at, true)} {words('at')}{' '}
            {clock(next.starts_at)}
          </b>
          <span>
            {next.title} · {next.assigned || 'Any available barber'}
          </span>
          <span className="link">{words('View ticket')}</span>
        </a>
      ) : (
        <p>{words('No upcoming confirmed appointments.')}</p>
      )}
      {barber && (
        <p>
          {words('Favorite barber ·')} {barber.name}
        </p>
      )}
      {c.shop.reservations && c.services.length > 0 && (
        <div className="row flex-wrap">
          {usual?.count > 0 && (
            <a className="link" href={'/book?service=' + encodeURIComponent(usual.service.id)}>
              {words('Repeat your usual ·')} {usual.service.name}
            </a>
          )}
          <a
            className="btn small"
            href={barber ? '/book?barber=' + encodeURIComponent(barber.id) : '/book'}
          >
            {barber ? 'Book with ' + barber.name : words('Choose a haircut')}
          </a>
        </div>
      )}
      <a className="link" href="#rewards">
        {words('Haircut passport and rewards')}
      </a>
    </section>
  )
}
export function History({ c, compact = false }: { c: Catalog; compact?: boolean }) {
  const words = useWords()

  const { data, error, refresh } = useLoad<Mine>('mine', {}, compact ? 0 : 15000)
  const [focus, select] = useState(() =>
    typeof window !== 'undefined' ? new URLSearchParams(location.search).get('visit') || '' : '',
  )
  if (!data) return <LoadState error={error} refresh={refresh} />
  const visits = data.visits.filter((v) => !compact || v.linked)
  const chosen = visits.find((v) => v.id === (focus || data.guestId)) || visits[0]
  if (!chosen && compact) return <AccountSummary c={c} visits={visits} now={data.now} />
  if (!chosen)
    return (
      <>
        <h2>{compact ? 'Past visits' : words('My bookings')}</h2>
        <p>
          {c.user
            ? words('You have no saved visits yet.')
            : 'Open the private link you saved after booking, or sign in to see your visits. Lost the link? Contact the shop using your original contact details.'}
        </p>
        {!c.user && (
          <>
            <a href="/account" className="btn">
              {words('Sign in')}
            </a>
            <a className="link" href={c.shop.facebook}>
              {words('Recover a private link')}
            </a>
          </>
        )}
        {c.shop.reservations && c.services.length ? (
          <a className="btn secondary" href="/book">
            {words('Book a haircut')}
          </a>
        ) : (
          <a className="btn secondary" href={c.shop.facebook}>
            {words('Ask about walk-ins')}
          </a>
        )}
      </>
    )
  return (
    <>
      <Feedback error={error} retry={refresh} />
      {compact && <AccountSummary c={c} visits={visits} now={data.now} />}
      {(compact || visits.length > 1) && (
        <HistoryList compact={compact}>
          {compact ? (
            <summary>
              {words('Visit history ·')} {visits.length}
            </summary>
          ) : (
            <h2>{words('My bookings')}</h2>
          )}
          {visits.map((v) => (
            <div key={v.id} className="panel stack smallgap">
              <button
                className="row text-left min-h-11"
                onClick={() => {
                  if (compact) location.assign(location.origin + '/bookings?visit=' + v.id)
                  else select(v.id)
                }}
              >
                <span>
                  <b>{v.title}</b>
                  <span className="block caption">
                    {dateLabel(v.starts_at, true)} · {clock(v.starts_at)}
                  </span>
                </span>
                <strong className="text-sm">{words(stateName(v))}</strong>
              </button>
              <Rebook v={v} />
            </div>
          ))}
        </HistoryList>
      )}
      {!compact && (
        <Receipt
          key={chosen.id}
          now={data.now}
          v={chosen}
          c={c}
          token={chosen.id === data.guestId ? data.privateToken : undefined}
          refresh={refresh}
        />
      )}
    </>
  )
}
function Rebook({ v }: { v: Visit }) {
  const words = useWords()

  return (
    <a
      className="link"
      href={
        '/book?' +
        new URLSearchParams({
          service: v.service,
          barber: v.barber || v.preferred || '',
          repeat: '1',
          usual: String(Math.floor((Date.parse(v.starts_at) - midnight(dayOf(v.starts_at))) / minute)),
        })
      }
    >
      {words('Book again')}
    </a>
  )
}
function PaymentProgress({ v }: { v: Visit }) {
  const words = useWords()

  const progress = paymentProgress(v)
  if (!progress) return null
  const labels = [
    { name: 'Submit reference', done: progress.submitted, active: progress.current === 'submit' },
    { name: 'Shop review', done: progress.verified, active: progress.current === 'review' },
    { name: 'Deposit verified', done: progress.verified, active: progress.current === 'verified' },
  ]
  const detail = {
    submit: 'Submit your GCash reference while the hold is active.',
    review: 'The shop is checking your reported payment.',
    verified: 'Your deposit has been recorded.',
    followup: 'The shop needs to follow up on this payment. Contact the shop for help.',
    ended: 'The checkout has ended. Contact the shop if you already paid.',
  }[progress.current]
  return (
    <section className="panel stack smallgap" aria-label="GCash payment progress">
      <h2>{words('Payment progress')}</h2>
      <ol className="payment-steps">
        {labels.map((step, i) => (
          <li
            key={step.name}
            aria-current={step.active ? 'step' : undefined}
            className={step.done ? 'done' : step.active ? 'active' : ''}
          >
            <span>{step.done ? '✓' : i + 1}</span> {step.name}
          </li>
        ))}
      </ol>
      <p className="caption">{detail}</p>
    </section>
  )
}
function Receipt({
  now,
  v,
  c,
  token,
  refresh,
}: {
  now: number
  v: Visit
  c: Catalog
  token?: string
  refresh: () => Promise<void>
}) {
  const words = useWords()

  const a = useAction(),
    [dialog, set] = useState(''),
    [reference, ref] = useState(''),
    [late, report] = useState(false)
  const [current, tick] = useState(now)
  useEffect(() => {
    const at = Date.now()
    tick(now)
    const i = setInterval(() => tick(now + Date.now() - at), 1000)
    return () => clearInterval(i)
  }, [now])
  const seconds = Math.max(0, Math.ceil((Date.parse(v.hold_until) - current) / 1000)),
    hold = v.state === 'hold' && seconds > 0,
    request = v.state === 'request',
    review = v.state === 'review',
    confirmed = v.state === 'confirmed',
    upcoming = confirmed && v.attendance === 'scheduled' && Date.parse(v.starts_at) > current,
    deadline = Date.parse(v.starts_at) - (v.change_cutoff ?? c.shop.cutoff) * minute,
    editable = upcoming && current <= deadline
  useEffect(() => {
    if (v.state === 'hold' && seconds === 0) void refresh()
  }, [seconds, v.state, refresh])
  const qr = useLoad<{ image: string }>('qr', { id: v.id }, 0, hold && !c.shop.demo)
  const update = (action: string, extra: object = {}) =>
    a.run(async () => {
      await api(action, { id: v.id, ...extra })
      set('')
      await refresh()
    })
  const t = labels(c.shop.profile.language)
  const title = upcoming
    ? t('You’re booked!')
    : (v.state === 'hold' && !hold) || (v.state === 'expired' && v.hold_until)
      ? 'Hold expired'
      : request
        ? t('Awaiting approval')
        : words(stateName(v))
  return (
    <article className="stack receipt">
      <div aria-live="polite" className={'receipt-head ' + (confirmed ? 'verified' : '')}>
        <span>{confirmed ? <Check size={28} weight="bold" /> : <Clock size={30} />}</span>
        <h1>{title}</h1>
        <div className="eyebrow">
          {review
            ? 'GCash　/　Slot held'
            : request
              ? 'No deposit　/　Slot open'
              : confirmed
                ? words(stateName(v)) + '　/　' + v.code
                : v.code}
        </div>
      </div>
      <PaymentProgress v={v} />
      <section aria-label={words('Appointment ticket')} className="ticket-details panel stack smallgap">
        <header className="row flex-wrap">
          <strong>{dateLabel(v.starts_at)}</strong>
          <span className="caption-3">{c.shop.profile.name}</span>
        </header>
        <h2>
          {clock(v.starts_at)} – {clock(v.ends_at)}
        </h2>
        <p>
          {v.title} · {v.assigned || v.preference || 'Any available barber'}
        </p>
        <p>{v.duration} min</p>
        {v.estimatedStart !== undefined &&
          (v.attendance === 'checked-in' || v.estimatedStart > Date.parse(v.starts_at) + 4 * 60000) && (
            <p className="info" role="status">
              {v.estimatedStart > Date.parse(v.starts_at) + 4 * 60000
                ? words('Your barber or chair may be running late. Your booked time stays the same.')
                : words('Your place in the queue is saved.')}{' '}
              {words('Estimated start')} · {clock(v.estimatedStart)}
            </p>
          )}
        {v.balance_method && (
          <p>
            {words('At the shop ·')} {v.balance_method}
          </p>
        )}
        {v.policy && (
          <details>
            <summary>{words('Terms at booking')}</summary>
            <p>{v.policy}</p>
          </details>
        )}
        <hr className="ticket-tear" />
        <div className="row">
          <span>{words('Full price')}</span>
          <b>{money(v.price)}</b>
        </div>
        {review && (
          <div className="row">
            <span>{words('Deposit under review')}</span>
            <b>{money(v.deposit)}</b>
          </div>
        )}
        {v.credit > 0 && (
          <div className="row text-green">
            <span>{words('Verified deposit')}</span>
            <b>{money(v.credit)}</b>
          </div>
        )}
        <div className="row">
          <strong>
            {confirmed
              ? words('Balance at the shop')
              : request
                ? words('Due if approved')
                : words('Balance before verification')}
          </strong>
          <b>{money(v.price - v.credit)}</b>
        </div>
        {upcoming && (
          <section className="info stack smallgap" aria-label="Arrival details">
            <b>
              {words('Arrival ·')} {zoneLabel()} {words('time')}
            </b>
            <p>{c.shop.address}</p>
            <p>
              {words('Show')} <strong>{v.code}</strong> {words('when you arrive.')}
            </p>
            {editable ? (
              <p>
                {words('Change or cancel online by')} {dateLabel(deadline, true)} {words('at')}{' '}
                {clock(deadline)}.
              </p>
            ) : (
              <p>{words('Online changes have closed. Contact the shop if your plans change.')}</p>
            )}
            <a href={c.shop.facebook} className="link self-start">
              {words('Contact the shop')}
            </a>
          </section>
        )}
      </section>
      {v.credit > 0 && (
        <button
          className="btn secondary"
          disabled={a.busy}
          onClick={() =>
            void a.run(async () => {
              const { depositReceipt } = await import('@/lib/receipt-pdf')
              const bytes = await depositReceipt(v, c.shop.profile)
              const url = URL.createObjectURL(
                new Blob([Uint8Array.from(bytes).buffer], { type: 'application/pdf' }),
              )
              const link = document.createElement('a')
              link.href = url
              link.download = 'librebarber-deposit-' + v.code + '.pdf'
              link.click()
              setTimeout(() => URL.revokeObjectURL(url), 1000)
            })
          }
        >
          {words('Download deposit receipt (PDF)')}
        </button>
      )}
      {request && (
        <p>
          {words('Your time is still open until staff approve it. Save your link and check back here.')}
        </p>
      )}
      {review && (
        <p className="info">
          {words('Your slot is protected while staff check GCash. Please don’t send another payment.')}
        </p>
      )}
      {v.refund_status && (
        <section className="panel stack smallgap" aria-label={words('Refund status')}>
          <h2>{words('Refund status')}</h2>
          <b>
            {
              {
                pending: 'Awaiting shop review',
                processing: 'Processing',
                refunded: 'Refund recorded',
                'no-refund': 'No refund recorded',
              }[v.refund_status]
            }
          </b>
          {v.refund_amount != null && v.refund_amount > 0 && (
            <p>
              {words('Amount ·')} {money(v.refund_amount)}
            </p>
          )}
          {v.refund_updated_at && (
            <p className="caption">
              {words('Updated')} {dateLabel(v.refund_updated_at, true)}
            </p>
          )}
          <a className="link" href={c.shop.facebook}>
            {words('Contact the shop about this refund')}
          </a>
        </section>
      )}
      {v.problem && !v.refund_status && (
        <p className="alert">
          {words(
            'Payment follow-up is open. Please don’t send another payment. Contact the shop to reconcile it.',
          )}
        </p>
      )}
      {v.reason && <p>{v.reason}</p>}
      {token && <Copy value={location.origin + '/bookings#' + token} />}
      {hold && <PaymentGuide demo={c.shop.demo} expanded />}
      {hold && (
        <div className="panel stack text-center">
          <div className="row">
            <h2>{words('GCash deposit')}</h2>
            <b className="tabular-nums text-bronze">
              <span aria-label="Hold time remaining">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
              </span>
            </b>
          </div>
          <strong>{v.merchant}</strong>
          <p>
            {money(v.deposit)} {words('now ·')} {money(v.price - v.deposit)} {words('at the shop')}
          </p>
          {c.shop.demo ? (
            <>
              <div className="demo-qr">
                DEMO
                <br />
                {words('NO PAYMENT')}
              </div>
              <p>
                {words(
                  'Simulation only. Enter a fictional reference such as SIM plus six digits. No money will move.',
                )}
              </p>
            </>
          ) : qr.data ? (
            <>
              <img className="qr" src={qr.data.image} alt="Merchant GCash QR" />
              <a download="librebarber-gcash.png" href={qr.data.image} className="link">
                {words('Save QR')}
              </a>
            </>
          ) : (
            <LoadState {...qr} />
          )}
          <p>
            {words('Save your private link before opening GCash. Never share a PIN, password or OTP.')}
          </p>
        </div>
      )}
      {v.hold_until && !hold && !review && !confirmed && !v.claim && !late && (
        <button className="btn secondary" onClick={() => report(true)}>
          {words('I already paid')}
        </button>
      )}
      {(hold || (late && !v.claim)) && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void update('claim', { reference })
          }}
        >
          {!hold && <p>{words('This report opens a payment case. It does not reclaim a slot.')}</p>}
          <label>
            {words('GCash transaction reference')}
            <input
              required
              minLength={4}
              maxLength={40}
              value={reference}
              onChange={(e) => ref(e.target.value)}
              autoComplete="off"
            />
          </label>
          <button className="btn" disabled={a.busy}>
            {words('Submit payment reference')}
          </button>
        </form>
      )}
      {a.feedback}
      {v.proposed_at && (request || upcoming || (v.state === 'expired' && v.problem)) && (
        <div className="info stack">
          <b>{words('Staff proposed another time')}</b>
          <p>
            {dateLabel(v.proposed_at)} · {clock(v.proposed_at)} · {v.proposal || 'Any available barber'}
          </p>
          <button disabled={a.busy} className="btn" onClick={() => update('accept')}>
            {words('Accept proposed visit')}
          </button>
        </div>
      )}
      {upcoming && (
        <>
          <a
            className="btn secondary"
            download="librebarber.ics"
            href={
              'data:text/calendar;charset=utf-8,' +
              encodeURIComponent(calendar(v, c.shop.profile, c.shop.address))
            }
          >
            {words('Add to Apple Calendar or Outlook (.ics)')}
          </a>
          <a
            className="btn secondary"
            target="_blank"
            rel="noreferrer"
            href={googleCalendar(v, c.shop.profile.name, c.shop.address)}
          >
            {words('Add to Google Calendar')}
          </a>
          <p className="caption">
            {words('Calendar copies won’t update automatically. Check here for changes.')}
          </p>
          {hasDirections(c.shop) && (
            <a className="link" href={maps(c.shop)}>
              {words('Get directions')}
            </a>
          )}
        </>
      )}
      {(hold || request || review || v.problem) && (
        <button className="btn secondary" onClick={refresh}>
          {words('Refresh status')}
        </button>
      )}
      {(editable || request || hold) && (
        <div className="flex gap-6 justify-center">
          {!hold && (
            <button className="link" onClick={() => set('move')}>
              {words('Reschedule')}
            </button>
          )}
          <button className="link" onClick={() => set('cancel')}>
            {request ? 'Withdraw request' : hold ? 'Release hold' : 'Cancel booking'}
          </button>
        </div>
      )}
      {upcoming && !editable && (
        <p>{words('The online change deadline has passed. Contact the shop for help.')}</p>
      )}
      {c.user && !v.linked && (
        <button className="link" onClick={() => update('link')}>
          {words('Save to my account')}
        </button>
      )}
      {!hold && !request && !review && !upcoming && <Rebook v={v} />}
      <a href={c.shop.facebook} className="link">
        {review || v.problem ? 'Get help with my payment' : words('Contact the shop')}
      </a>
      {dialog === 'move' && (
        <Dialog title={words('Reschedule')} close={() => set('')}>
          <Move
            c={c}
            v={v}
            done={async () => {
              set('')
              await refresh()
            }}
          />
        </Dialog>
      )}
      {dialog === 'cancel' && (
        <Dialog
          title={
            request ? 'Withdraw this request?' : hold ? 'Release this hold?' : 'Cancel this booking?'
          }
          close={() => set('')}
        >
          <div className="stack">
            <p>
              {request
                ? 'Your request will be withdrawn. You can choose another time whenever you’re ready.'
                : hold
                  ? 'The hold will end and the time will become available to other guests.'
                  : 'Your booking will be cancelled and the time will become available to other guests.'}
            </p>
            {v.credit > 0 && <p>{words('Your verified deposit will go to the owner for review.')}</p>}
            {a.feedback}
            <button className="btn" disabled={a.busy} onClick={() => update('cancel')}>
              {words('Confirm')} {request ? 'withdrawal' : 'cancellation'}
            </button>
            <button className="btn secondary" onClick={() => set('')}>
              {words('Go back')}
            </button>
          </div>
        </Dialog>
      )}
    </article>
  )
}
export function Account({
  staff = false,
  firstOwner = false,
}: {
  staff?: boolean
  firstOwner?: boolean
}) {
  const words = useWords()

  const router = useRouter()
  const [opening, transition] = useTransition()
  const l = useLoad<Catalog>('catalog'),
    a = useAction(),
    [challenge, ask] = useState(''),
    [mode, modeSet] = useState('login'),
    [email, mail] = useState(''),
    [password, pwd] = useState(''),
    handled = useRef('')
  useEffect(() => {
    function recover() {
      if (!location.hash || handled.current === location.hash) return
      handled.current = location.hash
      const params = new URLSearchParams(location.hash.slice(1)),
        hash = params.get('hash'),
        type = params.get('type')
      if (hash)
        void a.run(async () => {
          const result = await api<{ challenge?: boolean }>('recover', { hash, type })
          history.replaceState(null, '', location.pathname)
          if (result.challenge) {
            ask(type === 'signup' ? 'login' : 'password')
            return
          }
          modeSet(type === 'signup' ? 'login' : 'password')
          await l.refresh()
        })
    }
    recover()
    window.addEventListener('hashchange', recover)
    return () => window.removeEventListener('hashchange', recover)
    // Each email token is consumed once, including links opened in this same tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const c = l.data
  if (!c)
    return (
      <Shell narrow>
        <LoadState {...l} />
      </Shell>
    )
  if (challenge)
    return (
      <Shell narrow>
        <h1>{words('Verify sign-in')}</h1>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const code = new FormData(e.currentTarget).get('code')
            void a.run(async () => {
              await api('factor', { mode: 'verify', code })
              if (staff && challenge !== 'password') {
                startDesk()
                location.replace(challenge === 'setup' ? '/staff/setup' : '/staff/calendar')
                return
              }
              modeSet(challenge)
              ask('')
              await l.refresh()
            })
          }}
        >
          <label>
            {words('Authenticator code')}
            <input name="code" autoComplete="one-time-code" required />
          </label>
          <small>
            {words(
              'Use a new six-digit code. If you lost your phone, enter your recovery key to turn off two-step sign-in.',
            )}
          </small>
          {a.feedback}
          <button className="btn" disabled={a.busy}>
            {words('Verify code')}
          </button>
          <button className="link" type="button" onClick={logoutPending}>
            {words('Cancel sign-in')}
          </button>
        </form>
      </Shell>
    )
  async function logoutPending() {
    await api('logout')
    location.reload()
  }
  const title = words(
    firstOwner
      ? words('Set up my shop')
      : mode === 'signup'
        ? 'Create account'
        : mode === 'reset'
          ? 'Reset password'
          : mode === 'password'
            ? words('Set a new password')
            : staff
              ? 'Staff sign-in'
              : 'Sign in',
  )
  const logout = () =>
    a.run(async () => {
      await api('logout')
      location.assign(staff ? '/staff/login' : '/account')
    })
  return (
    <Shell narrow>
      <div className="eyebrow">
        {firstOwner ? words('First owner') : staff ? words('Staff access') : words('My account')}
      </div>
      {c.user && mode !== 'password' && !firstOwner ? (
        <>
          <h1>{staff ? words('Staff access') : words('Your account')}</h1>
          {!staff && (
            <>
              <History compact c={c} />
              <ReturnReminder email={!!c.reminders} demo={c.shop.demo} />
              <div id="rewards">
                <PassportPanel />
              </div>
            </>
          )}
          {staff ? (
            c.role === 'customer' ? (
              <p>{words('An invitation or active shift is required. Contact the owner.')}</p>
            ) : (
              <a className="btn" href="/staff/calendar">
                {words('Open calendar')}
              </a>
            )
          ) : (
            <>
              <form
                className="panel stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  const data = Object.fromEntries(new FormData(e.currentTarget))
                  void a.run(async () => {
                    await api('profile', data)
                    await l.refresh()
                  }, 'Contact details saved.')
                }}
              >
                <label>
                  {words('Name')}
                  <input name="name" defaultValue={c.profile?.name} required />
                </label>
                <label>
                  {words('Mobile number')}
                  <input type="tel" required name="phone" defaultValue={c.profile?.phone} />
                </label>
                <label>
                  {words('Contact preference')}
                  <select name="preference" defaultValue={c.profile?.preference}>
                    <option value={'Phone'}>{words('Phone')}</option>
                    <option>Facebook</option>
                  </select>
                </label>
                <button className="btn" disabled={a.busy}>
                  {words('Save contact details')}
                </button>
              </form>
              <a className="btn secondary" href="/bookings">
                {words('My bookings')}
              </a>
            </>
          )}
          {a.feedback}
          <div className="row">
            <button className="link" onClick={() => modeSet('password')}>
              {words('Change password')}
            </button>
            <button className="link" onClick={logout}>
              {words('Sign out')}
            </button>
          </div>
          <Access />
          {!staff && <Privacy />}

          {!staff && <PushSettings />}
          {!staff && <WaitlistEntries />}
        </>
      ) : (
        <>
          <h1>{title}</h1>
          <p>
            {firstOwner
              ? words(
                  'Sign in with the email and password you verified in Step 8. This account will control the shop.',
                )
              : staff
                ? words('Use your individual invitation or staff account.')
                : words('Your account is optional. You can always book as a guest.')}
          </p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const ownerCode = firstOwner ? new FormData(e.currentTarget).get('ownerCode') : undefined
              void a.run(async () => {
                const result = await api<{ message?: string; setup?: boolean; challenge?: boolean }>(
                  mode,
                  {
                    email,
                    password,
                    staff,
                    ownerCode,
                  },
                )
                if (result.challenge) {
                  pwd('')
                  ask(result.setup ? 'setup' : 'login')
                  return
                }
                if (result.message) {
                  a.say(result.message)
                  return
                }
                if (staff) {
                  startDesk()
                  transition(() => router.replace(result.setup ? '/staff/setup' : '/staff/calendar'))
                } else {
                  pwd('')
                  modeSet('login')
                  await l.refresh()
                }
              })
            }}
          >
            {mode !== 'password' && (
              <label>
                Email address
                <input
                  type="email"
                  value={email}
                  onChange={(e) => mail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </label>
            )}
            {mode !== 'reset' && (
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => pwd(e.target.value)}
                  minLength={10}
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <span className="caption">{words('At least 10 characters')}</span>
              </label>
            )}
            {firstOwner && (
              <label>
                {words('Owner setup code')}
                <input
                  name="ownerCode"
                  type="password"
                  required
                  autoComplete="off"
                  spellCheck={false}
                  minLength={64}
                  maxLength={64}
                />
                <span className="caption">{words('Paste the 64 characters you saved in Step 6.')}</span>
              </label>
            )}
            {a.feedback}
            <button className="btn" disabled={a.busy || opening} aria-busy={a.busy || opening}>
              {opening
                ? firstOwner
                  ? words('Opening shop setup…')
                  : words('Opening calendar…')
                : a.busy
                  ? words('Please wait…')
                  : mode === 'reset'
                    ? words('Request recovery link')
                    : title}
            </button>
          </form>
          <div className="row">
            {firstOwner ? (
              <a className="link" href="/staff/login">
                {words('Already set up? Staff sign-in')}
              </a>
            ) : mode !== 'login' ? (
              <button className="link" onClick={() => modeSet('login')}>
                {words('Back to sign in')}
              </button>
            ) : (
              <>
                {!staff && (
                  <button className="link" onClick={() => modeSet('signup')}>
                    {words('Create account')}
                  </button>
                )}
                <button className="link" onClick={() => modeSet('reset')}>
                  {words('Forgot password?')}
                </button>
              </>
            )}
          </div>
          {c.shop.demo && (
            <p className="info">
              {words('Local demo only. Use fictional details. No emails or payments are sent.')}
            </p>
          )}
        </>
      )}
    </Shell>
  )
}
