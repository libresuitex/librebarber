import { useEffect, useState, useCallback, useRef } from 'react'
import { api } from './ui'
const key = 'librebarber:desk'
const timeout = 10 * 60 * 1000
function write(value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* in-memory timeout still applies */
  }
}
export function startDesk() {
  write(String(Date.now()))
}
export function useDeskLock(active: boolean) {
  const [locked, set] = useState(false)
  const [failed, fail] = useState(false)
  const running = useRef(false)
  const lock = useCallback(async () => {
    if (running.current) return
    running.current = true
    set(true)
    fail(false)
    write('locked')
    try {
      await api('logout')
      write('signed-out')
      location.replace('/staff/login')
    } catch {
      running.current = false
      fail(true)
    }
  }, [])
  useEffect(() => {
    if (!active || locked) return
    let last = Date.now()
    function check() {
      try {
        const value = localStorage.getItem(key)
        if (value === 'locked') {
          void lock()
          return
        }
        if (value === 'signed-out') {
          set(true)
          location.replace('/staff/login')
          return
        }
        last = Number(value) || last
      } catch {}
      if (Date.now() - last >= timeout) void lock()
    }
    function activity() {
      check()
      if (!running.current && Date.now() - last > 1000) {
        last = Date.now()
        startDesk()
      }
    }
    function shared(e: StorageEvent) {
      if (e.key !== key) return
      if (e.newValue === 'locked') {
        set(true)
        return
      }
      if (e.newValue === 'signed-out') location.replace('/staff/login')
    }
    const controller = new AbortController()
    const opts = { signal: controller.signal }
    window.addEventListener('storage', shared, opts)
    window.addEventListener('pageshow', check, opts)
    document.addEventListener('visibilitychange', check, opts)
    for (const event of ['pointerdown', 'keydown', 'input', 'wheel'])
      window.addEventListener(event, activity, opts)
    check()
    const timer = setInterval(check, 5000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [active, locked, lock])
  useEffect(() => {
    if (!locked) return
    const changed = (e: StorageEvent) => {
      if (e.key === key && e.newValue === 'signed-out') location.replace('/staff/login')
    }
    window.addEventListener('storage', changed)
    window.addEventListener('online', lock)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener('online', lock)
    }
  }, [locked, lock])
  return {
    lock,
    screen: locked ? (
      <main id="main" className="narrow stack">
        <h1>Desk locked</h1>
        <p role="status">
          {failed
            ? 'Reconnect to finish signing out. Stay with this device until sign out completes.'
            : 'Sign out in progress. Sign in again to continue.'}
        </p>
        <button className="btn" onClick={() => void lock()}>
          Finish signing out
        </button>
      </main>
    ) : null,
  }
}
