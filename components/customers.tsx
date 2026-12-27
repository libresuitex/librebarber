'use client'
import { api, useAction } from './ui'
import { money, dateLabel } from '@/lib/model'
import type { Client, Details } from '@/lib/customers'
import { useState } from 'react'
import type { Directory } from '@/lib/customers'
import { useLoad, LoadState } from './ui'
export default function Customers() {
  const [q, search] = useState(''),
    [page, turn] = useState(0),
    [id, pick] = useState('')
  const l = useLoad<Directory>('directory', { q, page })
  const selected = l.data?.rows.find((c) => c.id === id)
  return (
    <div className="clients">
      <header className="client-row">
        <div>
          <div className="eyebrow">Owner · Linked accounts</div>
          <h1>Customers</h1>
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
            Name or mobile number
            <input name="q" type="search" maxLength={100} />
          </label>
          <button className="btn small">Search</button>
        </form>
      </header>
      {!l.data || l.error ? (
        <LoadState {...l} />
      ) : (
        <div className="directory">
          <section className="panel">
            {!l.data.rows.length && <p>No matching accounts. Guest bookings stay separate.</p>}
            {l.data.rows.slice(0, 30).map((c) => (
              <button
                className="record"
                key={c.id}
                aria-pressed={c.id === id}
                onClick={() => pick(c.id)}
              >
                <b>{c.name || 'Unnamed customer'}</b>
                <br />
                {c.phone || 'No phone'} · {c.count} visits
              </button>
            ))}
            <div className="client-row">
              <button className="link" disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </button>
              Page {page + 1}
              <button
                className="link"
                disabled={l.data.rows.length <= 30}
                onClick={() => turn(page + 1)}
              >
                Next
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
              <p>Select a customer to see contact preferences.</p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function Contact({ c, refresh }: { c: Client; refresh: () => Promise<void> }) {
  const a = useAction()
  return (
    <details>
      <summary>Edit contact</summary>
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
          Name
          <input required name="name" defaultValue={c.name} maxLength={80} />
        </label>
        <label>
          Mobile number
          <input
            required
            name="phone"
            pattern="09[0-9]{9}"
            placeholder="09XXXXXXXXX"
            defaultValue={c.phone}
          />
        </label>
        <label>
          Contact preference
          <select name="preference" defaultValue={c.preference}>
            <option>Phone</option>
            <option>Facebook</option>
          </select>
        </label>
        {a.feedback}
        <button disabled={a.busy} className="btn small">
          Save contact
        </button>
      </form>
    </details>
  )
}
export function ClientCard({ client, visit }: { client?: string; visit?: string }) {
  const l = useLoad<Details>('client-details', { client, visit })
  if (!l.data || l.error) return <LoadState {...l} />
  const d = l.data
  return (
    <section className="stack">
      <h3>Visit history</h3>
      <p>Verified deposits and checkout payments, less refunds and tips · {money(d.spent)}</p>
      {!d.visits.length && <p>No linked bookings yet.</p>}
      {d.visits.map((v) => (
        <div className="panel stack" key={v.id}>
          <b>
            {v.title} · {dateLabel(v.starts_at)}
          </b>
          <p>
            {v.assigned} · {v.state === 'confirmed' ? v.attendance : v.state} · {money(v.paid)}
          </p>
        </div>
      ))}
    </section>
  )
}
