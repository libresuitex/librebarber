import { useWords } from '@/components/words'
import { useState, useLayoutEffect, useEffect, useRef } from 'react'
import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr/MagnifyingGlass'
import type { staffSearch } from '@/lib/staff-search'
import { clock, dateLabel } from '@/lib/model'
import { Dialog, useLoad, LoadState } from './ui'

type Results = Awaited<ReturnType<typeof staffSearch>>
function Matches({ q }: { q: string }) {
  const words = useWords()

  const load = useLoad<Results>('staff-search', { q })
  if (!load.data) return <LoadState {...load} />
  const { visits, customers, products } = load.data
  return (
    <div className="stack smallgap" aria-live="polite">
      {!visits.length && !customers.length && !products.length && <p>{words('No matching records.')}</p>}
      {visits.map((v) => (
        <a
          key={v.id}
          className="panel"
          href={
            v.state === 'request'
              ? '/staff/requests?visit=' + v.id
              : '/staff/calendar?day=' + v.day + '&visit=' + v.id
          }
        >
          <b>
            {v.name} · {v.code}
          </b>
          <span className="block caption">
            {dateLabel(v.starts_at, true)} · {clock(v.starts_at)} · {v.state}
          </span>
        </a>
      ))}
      {customers.map((c, i) => (
        <p key={i}>
          Customer · {c.name} · {c.phone}
        </p>
      ))}
      {products.map((p, i) => (
        <p key={i}>
          Stock · {p.name} · {p.stock === null ? 'Untracked' : p.stock + ' ' + p.unit}
        </p>
      ))}
    </div>
  )
}
export function StaffSearch({
  actions,
  owner,
}: {
  actions: { href: string; label: string }[]
  owner: boolean
}) {
  const words = useWords()

  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(''),
    [term, setTerm] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])
  const q = query.trim()
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q), 250)
    return () => clearTimeout(timer)
  }, [q])
  return (
    <>
      <button
        className="quick-find"
        aria-label={words('Quick search')}
        aria-keyshortcuts="Control+k Meta+k"
        onClick={() => setOpen(true)}
      >
        <MagnifyingGlass size={18} /> {words('Find')} <kbd>Ctrl K</kbd>
      </button>
      {open && (
        <Dialog
          title={words('Quick search')}
          close={() => {
            setOpen(false)
            setQuery('')
            setTerm('')
          }}
        >
          <div className="stack smallgap">
            <label>
              {owner ? words('Booking, customer or product') : words('Booking code or guest name')}
              <input
                ref={input}
                type="search"
                maxLength={64}
                placeholder="Enter at least two characters"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {q.length >= 2 && term === q && <Matches key={q} q={q} />}
            {actions
              .filter((a) => a.label.toLowerCase().includes(q.toLowerCase()))
              .map((a) => (
                <a key={a.href} className="link" href={a.href}>
                  {a.label}
                </a>
              ))}
          </div>
        </Dialog>
      )}
    </>
  )
}
