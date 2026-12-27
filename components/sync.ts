import { useEffect, useState } from 'react'
import { api, ApiError } from './ui'

// Keep the normal periodic refresh for time-based transitions and missed signals.
export function useScheduleSync(cursor: string | undefined, refresh: () => Promise<void>) {
  const [stale, mark] = useState(false)
  useEffect(() => {
    if (!cursor) return
    const controller = new AbortController()
    let busy = false
    let missed = false
    const offline = () => {
      missed = true
      mark(true)
    }
    window.addEventListener('offline', offline)
    if (!navigator.onLine) offline()
    const tick = async () => {
      if (busy || !navigator.onLine || document.hidden) return
      busy = true
      try {
        const change = await api<{ cursor: string }>('changes', {}, controller.signal)
        if (controller.signal.aborted) return
        if (missed || cursor !== change.cursor) await refresh()
        missed = false
        mark(false)
      } catch (e) {
        if (!controller.signal.aborted) offline()
        if (!controller.signal.aborted && e instanceof ApiError && [401, 403].includes(e.status))
          await refresh()
      } finally {
        busy = false
      }
    }
    const interval = setInterval(() => void tick(), 5000)
    return () => {
      window.removeEventListener('offline', offline)
      clearInterval(interval)
      controller.abort()
    }
  }, [cursor, refresh])
  return !!cursor && stale
}
