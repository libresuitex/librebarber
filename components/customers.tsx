'use client'
import { useWords } from '@/components/words'
import { Empty } from './empty'
import Image from 'next/image'
import { api, useAction, useLoad, LoadState } from './ui'
import { money, dateLabel } from '@/lib/model'
import type { Client, Details, Directory } from '@/lib/customers'
import { useState } from 'react'

export default function Customers() {
  const words = useWords()

  const [q, search] = useState(''),
    [inactive, filter] = useState(false),
    [page, turn] = useState(0),
    [id, pick] = useState('')
  const l = useLoad<Directory>('directory', { q, page, inactive })
  const selected = l.data?.rows.find((c) => c.id === id)
  return (
    <div className="clients">
      <header className="client-row">
        <div>
          <div className="eyebrow">{words('Owner · Linked accounts')}</div>
          <h1>{words('Customers')}</h1>
        </div>
        <form
          className="client-row"
          onSubmit={(e) => {
            e.preventDefault()
            search(String(new FormData(e.currentTarget).get('q')))
            turn(0)
            pick('')
          }}
        >
          <label>
            {words('Name or mobile number')}
            <input key={q} defaultValue={q} name="q" type="search" maxLength={100} />
          </label>
          <label>
            <input
              type="checkbox"
              disabled={!inactive && !l.data?.rules.inactiveDays}
              checked={inactive}
              onChange={(e) => {
                filter(e.target.checked)
                turn(0)
                pick('')
              }}
            />{' '}
            {words('Inactive repeat visitors')}{' '}
            {l.data?.rules.inactiveDays ? '· ' + l.data.rules.inactiveDays + ' days' : ''}
          </label>
          <button className="btn small">{words('Search')}</button>
        </form>
      </header>
      {l.data && <Insights stats={l.data.stats} />}
      {l.data && <Settings key={l.data.revision} d={l.data} refresh={l.refresh} />}
      {!l.data || l.error ? (
        <LoadState {...l} />
      ) : (
        <div className="directory">
          <section className="panel">
            {!l.data.rows.length && (
              <Empty title={words('No matching accounts')}>
                <p>
                  {words(
                    'Guest bookings stay separate. Linked accounts appear here after customers register.',
                  )}
                </p>
                {(q || inactive || page > 0) && (
                  <button
                    className="link"
                    onClick={() => {
                      search('')
                      filter(false)
                      turn(0)
                    }}
                  >
                    {words('Show all customers')}
                  </button>
                )}
              </Empty>
            )}
            {l.data.rows.slice(0, 30).map((c) => (
              <button
                className="record"
                key={c.id}
                aria-pressed={c.id === id}
                onClick={() => pick(c.id)}
              >
                <b>{c.name || 'Unnamed customer'}</b>
                <br />
                {c.phone || 'No phone'} · {c.count} {words('visits')}
                {c.inactive ? ' · Inactive' : ''}
              </button>
            ))}
            <div className="client-row">
              <button className="link" disabled={!page} onClick={() => turn(page - 1)}>
                {words('Previous')}
              </button>
              {words('Page')} {page + 1}
              <button
                className="link"
                disabled={l.data.rows.length <= 30}
                onClick={() => turn(page + 1)}
              >
                {words('Next')}
              </button>
            </div>
          </section>
          <section className="panel stack">
            {selected ? (
              <>
                <h2>{selected.name || 'Customer'}</h2>
                <p>
                  {selected.preference} · {selected.phone}
                </p>
                <Contact key={selected.id} c={selected} refresh={l.refresh} />
                <ClientCard key={'profile' + selected.id} client={selected.id} />
              </>
            ) : (
              <p>{words('Select a customer to see contact preferences.')}</p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function Contact({ c, refresh }: { c: Client; refresh: () => Promise<void> }) {
  const words = useWords()

  const a = useAction()
  return (
    <details>
      <summary>{words('Edit contact')}</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const data = Object.fromEntries(new FormData(e.currentTarget))
          void a.run(async () => {
            await api('client-details', { client: c.id, command: 'contact', ...data })
            await refresh()
          }, 'Contact saved.')
        }}
      >
        <label>
          {words('Name')}
          <input required name="name" defaultValue={c.name} maxLength={80} />
        </label>
        <label>
          {words('Mobile number')}
          <input required name="phone" type="tel" placeholder="+639XXXXXXXXX" defaultValue={c.phone} />
        </label>
        <label>
          {words('Contact preference')}
          <select name="preference" defaultValue={c.preference}>
            <option value={'Phone'}>{words('Phone')}</option>
            <option>Facebook</option>
          </select>
        </label>
        {a.feedback}
        <button disabled={a.busy} className="btn small">
          {words('Save contact')}
        </button>
      </form>
    </details>
  )
}
export function ClientCard({ client, visit }: { client?: string; visit?: string }) {
  const words = useWords()

  const l = useLoad<Details>('client-details', { client, visit })
  if (!l.data || l.error) return <LoadState {...l} />
  const d = l.data
  return (
    <section className="stack">
      {d.viewer === 'self' && d.hasProfile && <Reminder d={d} refresh={l.refresh} />}
      {d.viewer !== 'barber' && <Wallet d={d} refresh={l.refresh} />}
      {d.viewer !== 'self' && (
        <Note key={d.note?.revision} client={client} visit={visit} note={d.note} refresh={l.refresh} />
      )}
      {d.cuts.map((c) => (
        <div key={c.booking} className="panel stack">
          <b>
            {c.style} · {dateLabel(c.starts_at)}
          </b>
          <Photo key={c.revision} cut={c} client={client} visit={visit} refresh={l.refresh} />
          <span>
            {[c.guard && 'Guard ' + c.guard, c.length && 'Top ' + c.length, c.instructions]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      ))}
      {d.viewer !== 'barber' && (
        <>
          <h3>{words('Visit history')}</h3>
          <p>
            {words('Verified deposits and checkout payments, less refunds and tips ·')} {money(d.spent)}
          </p>
          {!d.visits.length && <p>{words('No linked bookings yet.')}</p>}
          {d.visits.map((v) => (
            <div className="panel stack" key={v.id}>
              <b>
                {v.title} · {dateLabel(v.starts_at)}
              </b>
              <p>
                {v.assigned} · {v.state === 'confirmed' ? v.attendance : v.state} · {money(v.paid)}
              </p>
              {v.attendance === 'completed' && (
                <Review
                  booking={v.id}
                  mine={d.viewer === 'self'}
                  value={d.feedback.find((x) => x.booking === v.id)}
                  refresh={l.refresh}
                />
              )}
              {d.viewer === 'self' && v.attendance === 'completed' && (
                <>
                  <Passport
                    booking={v.id}
                    cut={d.cuts.find((x) => x.booking === v.id)}
                    refresh={l.refresh}
                  />
                  <a
                    className="link"
                    href={
                      '/book?' +
                      new URLSearchParams({ service: v.service, barber: v.barber || '', repeat: '1' })
                    }
                  >
                    {words('Book this service again')}
                  </a>
                </>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  )
}

type Refresh = () => Promise<void>
type Cut = Details['cuts'][number]
function Passport({ booking, cut, refresh }: { booking: string; cut?: Cut; refresh: Refresh }) {
  const words = useWords()

  const a = useAction()
  return (
    <details>
      <summary>{cut ? 'Edit saved cut' : 'Save haircut details'}</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          void a.run(async () => {
            await api('client-details', {
              command: 'passport',
              booking,
              revision: cut?.revision,
              ...Object.fromEntries(data),
              shared: data.has('shared'),
            })
            await refresh()
          }, 'Cut saved.')
        }}
      >
        <label>
          {words('Haircut name')}
          <input name="style" required defaultValue={cut?.style} maxLength={80} />
        </label>
        <label>
          {words('Clipper guard')}
          <input name="guard" defaultValue={cut?.guard} maxLength={40} />
        </label>
        <label>
          {words('Length on top')}
          <input name="length" defaultValue={cut?.length} maxLength={40} />
        </label>
        <label>
          {words('Instructions')}
          <textarea name="instructions" defaultValue={cut?.instructions} maxLength={500} />
        </label>
        <label>
          <input type="checkbox" name="shared" defaultChecked={cut?.shared} />{' '}
          {words(
            'Share this cut and its photo with the owner and my assigned barber during an appointment',
          )}
        </label>
        {a.feedback}
        <button className="btn small" disabled={a.busy}>
          {words('Save cut')}
        </button>
        {cut && (
          <button
            type="button"
            className="link"
            disabled={a.busy}
            onClick={() =>
              void a.run(async () => {
                await api('client-details', { command: 'forget', booking, revision: cut.revision })
                await refresh()
              })
            }
          >
            {words('Delete saved cut')}
          </button>
        )}
      </form>
    </details>
  )
}
export function PassportPanel({ visit }: { visit?: string }) {
  const [open, set] = useState(false)
  return (
    <details className="panel" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>{visit ? 'Customer preferences' : 'Haircut passport, rewards & reminders'}</summary>
      {open && <ClientCard visit={visit} />}
    </details>
  )
}

async function picture(file: File) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 720 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.82)
}

function Photo({
  cut,
  client,
  visit,
  refresh,
}: {
  cut: Cut
  client?: string
  visit?: string
  refresh: Refresh
}) {
  const words = useWords()

  const [open, toggle] = useState(false)
  const l = useLoad<{ photo: string }>(
    'cut-photo',
    { client, visit, booking: cut.booking },
    0,
    open && cut.hasphoto,
  )
  const a = useAction()
  function save(file?: File) {
    void a.run(async () => {
      await api('client-details', {
        command: 'photo',
        booking: cut.booking,
        revision: cut.revision,
        photo: file ? await picture(file) : null,
        consent: !!file,
      })
      await refresh()
    })
  }
  if (!cut.hasphoto && (client || visit)) return null
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{cut.hasphoto ? 'View photo' : 'Add photo'}</summary>
      {open &&
        cut.hasphoto &&
        (l.data ? (
          <Image
            unoptimized
            src={l.data.photo}
            alt={cut.style}
            width={360}
            height={360}
            style={{ height: 'auto', maxWidth: '100%' }}
          />
        ) : (
          <LoadState {...l} />
        ))}
      {!client &&
        !visit &&
        (cut.hasphoto ? (
          <button className="link" disabled={a.busy} onClick={() => save()}>
            {words('Remove photo')}
          </button>
        ) : (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              save(new FormData(e.currentTarget).get('photo') as File)
            }}
          >
            <input aria-label="Haircut photo" name="photo" type="file" required accept="image/*" />
            <label>
              <input type="checkbox" required />{' '}
              {words('I consent to storing this photo. It follows this cut’s sharing setting (')}
              {cut.shared ? 'shared with the shop' : 'private'}).
            </label>
            <button className="btn small" disabled={a.busy}>
              {words('Save photo')}
            </button>
          </form>
        ))}
      {a.feedback}
    </details>
  )
}

function Note({
  client,
  visit,
  note,
  refresh,
}: {
  client?: string
  visit?: string
  note?: Details['note']
  refresh: Refresh
}) {
  const words = useWords()

  const a = useAction()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const body = new FormData(e.currentTarget).get('body')
        void a.run(async () => {
          await api('client-details', { client, visit, command: 'note', body, revision: note?.revision })
          await refresh()
        })
      }}
    >
      <label>
        {words('Private service note')}
        <textarea defaultValue={note?.body} maxLength={800} name="body" />
      </label>
      <small>
        {words('Only the owner and assigned barber can read this. Keep it about the haircut.')}
      </small>
      {a.feedback}
      <button className="btn small" disabled={a.busy}>
        {words('Save private note')}
      </button>
    </form>
  )
}

function Review({
  booking,
  mine,
  value,
  refresh,
}: {
  booking: string
  mine: boolean
  value?: Details['feedback'][number]
  refresh: Refresh
}) {
  const words = useWords()

  const a = useAction()
  function send(data: object) {
    void a.run(async () => {
      await api('client-details', { command: 'feedback', booking, ...data })
      await refresh()
    })
  }
  return (
    <>
      {value ? (
        <div>
          <b>{value.stars}/5</b> {value.body}{' '}
          {mine && (
            <button className="link" disabled={a.busy} onClick={() => send({ remove: true })}>
              {words('Delete feedback')}
            </button>
          )}
        </div>
      ) : (
        mine && (
          <details>
            <summary>{words('Rate this visit privately')}</summary>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                send({ stars: Number(data.get('stars')), body: data.get('body') })
              }}
            >
              <label>
                {words('Rating')}
                <select name="stars" required>
                  <option value="">{words('Select 1 to 5')}</option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                {words('Message for the owner')}
                <textarea maxLength={500} name="body" />
              </label>
              <button className="btn small" disabled={a.busy}>
                {words('Send feedback')}
              </button>
            </form>
          </details>
        )
      )}
      {a.feedback}
    </>
  )
}

function Settings({ d, refresh }: { d: Directory; refresh: Refresh }) {
  const words = useWords()

  const a = useAction()
  const r = d.rules
  return (
    <details className="panel">
      <summary>{words('Reward settings')}</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const rules = {
            enabled: f.has('enabled'),
            inactiveDays: Number(f.get('inactiveDays')),
            referral: Number(f.get('referral')),
            birthdayValue: Number(f.get('birthdayValue')),
            tiersEnabled: f.has('tiersEnabled'),
            tiers: r.tiers.map((_, i) => ({ name: f.get('name' + i), min: Number(f.get('min' + i)) })),
            stampsNeeded: Number(f.get('stampsNeeded')),
            earn: Number(f.get('earn')),
            threshold: Number(f.get('threshold')),
            value: Number(f.get('value')),
          }
          void a.run(async () => {
            await api('club', { rules, revision: d.revision })
            await refresh()
          })
        }}
      >
        <label>
          <input type="checkbox" name="enabled" defaultChecked={r.enabled} /> {words('Enable rewards')}
        </label>
        <label>
          {words('Points per paid visit')}
          <input name="earn" type="number" min="0" required defaultValue={r.earn} />
        </label>
        <label>
          {words('Points needed')}
          <input name="threshold" type="number" min="1" required defaultValue={r.threshold} />
        </label>
        <label>
          {words('Discount in whole currency units')}
          <input name="value" type="number" min="0" required defaultValue={r.value} />
        </label>
        <label>
          {words('Paid visits for a free service balance (10 suggested, 0 off)')}
          <input name="stampsNeeded" type="number" min="0" required defaultValue={r.stampsNeeded} />
        </label>
        <details>
          <summary>{words('Membership tiers')}</summary>
          <label>
            <input type="checkbox" name="tiersEnabled" defaultChecked={r.tiersEnabled} />{' '}
            {words('Show tiers by member checkouts')}
          </label>
          {r.tiers.map((x, i) => (
            <div className="client-row" key={i}>
              <label>
                {words('Tier')} {i + 1}
                <input name={'name' + i} required maxLength={36} defaultValue={x.name} />
              </label>
              <label>
                {words('Visits')}
                <input
                  type="number"
                  name={'min' + i}
                  min={0}
                  required
                  readOnly={!i}
                  defaultValue={x.min}
                />
              </label>
            </div>
          ))}
        </details>
        <label>
          {words('Birthday month discount in whole units (0 off)')}
          <input name="birthdayValue" type="number" min="0" required defaultValue={r.birthdayValue} />
        </label>
        <label>
          {words('Referral points for a friend’s first paid visit (0 off)')}
          <input name="referral" type="number" min="0" required defaultValue={r.referral} />
        </label>
        <label>
          {words('Days before a repeat visitor is inactive (0 off)')}
          <input name="inactiveDays" type="number" min="0" required defaultValue={r.inactiveDays} />
        </label>
        {a.feedback}
        <button className="btn small" disabled={a.busy}>
          {words('Save rules')}
        </button>
      </form>
    </details>
  )
}
function Wallet({ d, refresh }: { d: Details; refresh: Refresh }) {
  const words = useWords()

  const a = useAction()
  const w = d.wallet,
    r = d.rules
  if (!r.enabled && !w) return null
  return (
    <section className="panel stack">
      <h3>{words('Rewards')}</h3>
      {w && (w.points < 0 || w.stamps < 0) && (
        <p>
          {words('A corrected payment reversed credit you spent. Future visits restore the balance.')}
        </p>
      )}
      {d.tier && (
        <strong>
          {d.tier} · {w?.visits} {words('member visits')}
        </strong>
      )}
      {!r.enabled ? (
        <p>{words('Program paused')}</p>
      ) : (
        <p>
          {words('Earn')} {r.earn} {words('points per paid visit. Trade')} {r.threshold}{' '}
          {words('points for up to')} {money(r.value * 100)}{' '}
          {words('off a haircut. Reward visits earn no credit.')}
        </p>
      )}
      {w && (
        <b>
          {w.points} {words('points')}
        </b>
      )}
      {!!r.stampsNeeded && (
        <p>
          {w?.stamps ?? 0} / {r.stampsNeeded}{' '}
          {words('stamps. A full card covers the next service balance after deposit.')}
        </p>
      )}
      {w && d.viewer === 'self' && (!!r.birthdayValue || d.birthday) && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const date = new FormData(e.currentTarget).get('date')
            void a.run(async () => {
              await api('client-details', { command: 'birthday', date })
              await refresh()
            })
          }}
        >
          <label>
            {words('Birthday (optional, MM-DD)')}
            <input
              key={d.birthday}
              name="date"
              placeholder="04-21"
              maxLength={5}
              defaultValue={d.birthday || ''}
            />
          </label>
          <p>
            {words('Save for up to')} {money(r.birthdayValue * 100)}{' '}
            {words('off once in your birthday month. Clear and save to remove.')}
          </p>
          <button disabled={a.busy} className="btn small">
            {words('Save birthday')}
          </button>
        </form>
      )}
      {d.invite?.code && (
        <p style={{ overflowWrap: 'anywhere' }}>
          {words('Share your code before a friend’s first checkout. Earn')} {r.referral}{' '}
          {words('points if they pay without rewards.')} <code>{d.invite.code}</code>
        </p>
      )}
      {d.invite?.canrefer && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const code = new FormData(e.currentTarget).get('code')
            void a.run(async () => {
              await api('client-details', { command: 'refer', code })
              await refresh()
            })
          }}
        >
          <label>
            {words('Friend’s code (one time)')}
            <input name="code" required />
          </label>
          <button className="btn small" disabled={a.busy}>
            {words('Apply referral')}
          </button>
        </form>
      )}
      {d.viewer === 'self' && (
        <button
          className="btn secondary small"
          disabled={a.busy}
          onClick={() =>
            void a.run(async () => {
              await api('client-details', { command: 'join', joined: !w })
              await refresh()
            })
          }
        >
          {w ? 'Pause membership' : 'Join rewards'}
        </button>
      )}
      {a.feedback}
    </section>
  )
}

function Reminder({ d, refresh }: { d: Details; refresh: Refresh }) {
  const words = useWords()

  const a = useAction(),
    next = d.reminder
  return (
    <div className="stack">
      {next && (
        <a
          className="link"
          href={
            '/book?' +
            new URLSearchParams({ service: next.service, barber: next.barber || '', repeat: '1' })
          }
        >
          {next.due ? 'Time for a trim? Book again' : 'Suggested visit · ' + dateLabel(next.day)}
        </a>
      )}
      <label>
        <input
          type="checkbox"
          checked={d.reminders}
          disabled={a.busy}
          onChange={() =>
            void a.run(async () => {
              await api('client-details', { command: 'remind', on: !d.reminders })
              await refresh()
            })
          }
        />{' '}
        {words('Suggest my next cut here after two visits when I have no upcoming bookings')}
      </label>
      {a.feedback}
    </div>
  )
}

function Insights({ stats: s }: { stats: Directory['stats'] }) {
  const words = useWords()

  return (
    <details className="panel">
      <summary>{words('Customer insights · all linked accounts')}</summary>
      <div className="client-row">
        <p>
          <b>{money(s.paid)}</b>
          <br />
          {words('Lifetime payments after refunds, excluding tips')}
        </p>
        <p>
          <b>
            {s.repeat} {words('of')} {s.visitors}{' '}
            {s.visitors ? '(' + Math.round((100 * s.repeat) / s.visitors) + '%)' : ''}
          </b>
          <br />
          {words('Visitors who returned')}
        </p>
        <p>
          <b>
            {s.members} {words('members')}
          </b>
          <br />
          {s.redemptions} {words('rewards used')}
        </p>
        <p>
          <b>{s.rating ? s.rating + ' / 5' : 'No ratings yet'}</b>
          <br />
          {words('Private feedback')}
        </p>
      </div>
    </details>
  )
}
