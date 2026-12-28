'use client'

import { useEffect, useState } from 'react'
const key = 'librebarber:install:1'
const labels = [
  'I saved the app password',
  'I saved the owner code and deployed the settings',
  'I signed in as the owner',
]
export function Progress({ children }: { children: React.ReactNode[] }) {
  const [count, set] = useState(0)
  const [local, remember] = useState(true)
  useEffect(() => {
    function restore() {
      try {
        const raw = localStorage.getItem(key)
        set(raw && /^[0-3]$/.test(raw) ? Number(raw) : 0)
      } catch {
        remember(false)
      }
    }
    restore()
    window.addEventListener('storage', restore)
    return () => window.removeEventListener('storage', restore)
  }, [])
  function move(to: number) {
    set(to)
    try {
      localStorage.setItem(key, String(to))
    } catch {
      remember(false)
    }
  }
  return (
    <>
      <div className="stack smallgap">
        <label htmlFor="install-progress" aria-live="polite" aria-atomic="true">
          {count} of 3 complete · {local ? 'Saved on this browser' : 'Keep this tab open'}
        </label>
        <progress id="install-progress" value={count} max={3} className="w-full" />
        {count < 3 ? (
          <a className="link" href={'#install-' + count}>
            Continue with step {count + 1}
          </a>
        ) : (
          <a className="link" href="/staff/setup">
            Set up your shop
          </a>
        )}
      </div>
      {children.map((child, i) => (
        <section
          key={labels[i]}
          id={'install-' + i}
          tabIndex={-1}
          aria-labelledby={'install-title-' + i}
          className="stack panel scroll-mt-8 install-step"
        >
          {child}
          {i <= count && (
            <label className="check">
              <input
                type="checkbox"
                checked={i < count}
                onChange={(e) => move(e.target.checked ? i + 1 : i)}
              />
              {labels[i]}
            </label>
          )}
        </section>
      ))}
      {count > 0 && (
        <button type="button" className="link self-start" onClick={() => move(0)}>
          Reset checklist only
        </button>
      )}
    </>
  )
}
