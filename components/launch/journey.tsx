'use client'
import { useWords } from '@/components/words'
import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import type { Dashboard } from '@/lib/model'
import { useLoad, LoadState, Feedback } from '../ui'
import { useDeskLock } from '../desk-lock'
import { stages } from './stages'

export function SetupJourney() {
  const words = useWords()

  const l = useLoad<Dashboard>('admin', { section: 'setup' }, 0, true, true)
  const desk = useDeskLock(!!l.data)
  if (desk.screen) return desk.screen
  return (
    <main id="main" className="journey">
      {l.data?.role === 'owner' ? (
        <Journey key={l.data.uid} d={l.data} refresh={l.refresh} error={l.error} />
      ) : (
        <div className="journey-card stack">
          <LoadState {...l} />
          {l.error && (
            <>
              <p>
                {words(
                  'Sign in with the owner account verified during installation. Only an owner can change the shop.',
                )}
              </p>
              <Link className="btn" href="/staff/login">
                {words('Staff sign-in')}
              </Link>
              <a
                href="https://libresuitex.github.io/LibreBarber-Docs/#online/9"
                target="_blank"
                rel="noreferrer"
              >
                {words('First installation? Learn how to verify the owner ↗')}
              </a>
            </>
          )}
        </div>
      )}
    </main>
  )
}
function Journey({ d, refresh, error }: { d: Dashboard; refresh: () => Promise<void>; error: string }) {
  const words = useWords()

  const key = 'librebarber:setup:1:' + d.uid
  const [index, setIndex] = useState(() => {
    try {
      const last = Number(localStorage.getItem(key))
      return Number.isInteger(last) && stages[last] ? last : 0
    } catch {
      return 0
    }
  })
  const [remember, setRemember] = useState(true)
  const [starter, storeStarter] = useState<import('@/lib/starters').Starter | undefined>(() => {
    try {
      const saved = localStorage.getItem(key + ':starter')
      if (saved === 'solo' || saved === 'small' || saved === 'large') return saved
    } catch {}
  })
  function chooseStarter(value?: typeof starter) {
    storeStarter(value)
    try {
      if (value) localStorage.setItem(key + ':starter', value)
      else localStorage.removeItem(key + ':starter')
    } catch {
      setRemember(false)
    }
  }
  const [proof, record] = useState('')
  const page = useRef<HTMLDivElement>(null)
  const { View, title } = stages[index]
  function move(i: number) {
    if (!stages[i]) return
    try {
      localStorage.setItem(key, String(i))
    } catch {
      setRemember(false)
    }
    setIndex(i)
  }
  function next() {
    if (index < stages.length - 1) move(index + 1)
  }
  useEffect(() => {
    page.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [index])
  return (
    <div className="journey-shell">
      <div className="journey-head">
        <strong>{words('Shop setup')}</strong>
        <a href="/staff/settings">{words('Exit to settings')}</a>
      </div>
      {index > 0 && (
        <div className="journey-nav">
          <select
            aria-label={words('Go to setup step')}
            value={index}
            onChange={(e) => move(Number(e.target.value))}
          >
            {stages.map((s, i) => (
              <option key={s.title} value={i}>
                {i + 1}. {words(s.title)}
              </option>
            ))}
          </select>
          <span>
            {index + 1} {words('of')} {stages.length}
          </span>
          <progress aria-label={words('Setup position')} max={stages.length} value={index + 1} />
        </div>
      )}
      <div className="journey-card stack" ref={page} tabIndex={-1} key={index}>
        <Feedback error={error} retry={refresh} />
        {index > 0 && <h1>{words(title)}</h1>}
        <View
          starter={starter}
          chooseStarter={chooseStarter}
          proof={proof}
          record={record}
          d={d}
          next={next}
          move={move}
          refresh={refresh}
        />
      </div>
      <div className="journey-head">
        {index > 0 && <button onClick={() => move(index - 1)}>{words('Back')}</button>}
        {index > 0 && index < stages.length - 1 && (
          <button onClick={next}>{words('Skip for now')}</button>
        )}
      </div>
      <p className="setup-note">
        {remember
          ? 'This browser remembers your step. Use Save to apply edits before leaving.'
          : 'Browser storage is off. Use the step menu to return.'}
      </p>
    </div>
  )
}
