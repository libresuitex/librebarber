'use client'
import { useWords } from '@/components/words'
import { useState } from 'react'
import { clock, dateLabel, midnight } from '@/lib/model'
import { api, LoadState, useAction, useLoad } from './ui'

export function WaitlistJoin({
  user,
  day,
  service,
  barber,
}: {
  user: boolean
  day: string
  service: string
  barber: string
}) {
  const words = useWords()

  const a = useAction()
  const [joined, setJoined] = useState(false)
  const [email, setEmail] = useState('')
  return (
    <div className="stack smallgap">
      <b>{words('Wait for a time on this date')}</b>
      <span className="caption">
        {words('Join the waitlist for this haircut and date. A place is not reserved yet.')}
      </span>
      {!user ? (
        <a className="link" href="/account">
          {words('Sign in to join the waitlist')}
        </a>
      ) : joined ? (
        <span className="success" role="status">
          {words('Added to your waitlist. View it in Account.')}
        </span>
      ) : (
        <>
          <label>
            {words('Email for an opening alert (optional)')}
            <input
              type="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button
            className="btn secondary small"
            disabled={a.busy}
            onClick={() =>
              void a.run(async () => {
                await api('waitjoin', { day, service, barber, email })
                setJoined(true)
              })
            }
          >
            {words('Join waitlist')}
          </button>
          <span className="caption">
            {words('Email alerts require the shop’s email delivery setup.')}
          </span>
        </>
      )}
      {a.feedback}
    </div>
  )
}

type Entry = {
  id: string
  day: string
  title: string
  service: string
  barber: string | null
  closed: boolean
}
type Alert = {
  id: string
  starts_at: string
  expires_at: string
  service: string
  barber: string | null
  title: string
}
export function WaitlistEntries() {
  const words = useWords()

  const l = useLoad<{ entries: Entry[]; alerts: Alert[] }>('waitlist', {}, 30000),
    a = useAction()
  return (
    <section className="panel stack">
      <h2>{words('My waitlist')}</h2>
      {l.data?.alerts.map((alert) => (
        <div className="info stack smallgap" key={alert.id}>
          <b>{words('A time opened up')}</b>
          <span>
            {alert.title} · {dateLabel(alert.starts_at, true)} {words('at')} {clock(alert.starts_at)}
          </span>
          <p className="caption">
            {words('Book by')} {dateLabel(alert.expires_at, true)} {words('at')}{' '}
            {clock(alert.expires_at)}
            {words('. The time is confirmed through the usual booking flow.')}
          </p>
          <a
            className="btn small"
            href={
              '/book?' +
              new URLSearchParams({
                service: alert.service,
                barber: alert.barber || '',
                time: alert.starts_at,
                offer: alert.id,
              })
            }
          >
            {words('Book this time')}
          </a>
          <button
            className="link"
            disabled={a.busy}
            onClick={() =>
              void a.run(async () => {
                await api('waitdismiss', { id: alert.id })
                await l.refresh()
              })
            }
          >
            {words('Dismiss alert')}
          </button>
        </div>
      ))}
      {!l.data ? (
        <LoadState {...l} />
      ) : !l.data.entries.length ? (
        <p className="caption">{words('You have no upcoming waitlist entries.')}</p>
      ) : (
        l.data.entries.map((entry) => (
          <div className="row flex-wrap" key={entry.id}>
            <span>
              <b>{entry.title}</b> · {dateLabel(midnight(entry.day), true)}
              {entry.barber && <span className="caption block">{entry.barber}</span>}
              {entry.closed && (
                <span className="caption block">
                  {words('The shop is closed that day. Choose another date.')}
                </span>
              )}
            </span>
            {entry.closed && (
              <a
                className="link"
                href={
                  '/book?' +
                  new URLSearchParams({
                    service: entry.service,
                    barber: entry.barber || '',
                  })
                }
              >
                {words('Find another time')}
              </a>
            )}
            <button
              className="link"
              disabled={a.busy}
              onClick={() =>
                void a.run(async () => {
                  await api('waitleave', { id: entry.id })
                  await l.refresh()
                })
              }
            >
              {words('Leave waitlist')}
            </button>
          </div>
        ))
      )}
      {a.feedback}
    </section>
  )
}
