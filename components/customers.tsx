'use client'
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
