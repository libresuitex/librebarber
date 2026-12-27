import { useEffect } from 'react'
import { api, ApiError } from './ui'

// Keep the normal periodic refresh for time-based transitions and missed signals.
export function useScheduleSync(cursor: string | undefined, refresh: () => Promise<void>) {
  useEffect(() => {
    if (!cursor) return
    const controller = new AbortController()
    let busy = false
    const tick = async () => {
      if (busy || !navigator.onLine || document.hidden) return
      busy = true
      try {
        const change = await api<{ cursor: string }>('changes', {}, controller.signal)
        if (!controller.signal.aborted && cursor !== change.cursor) await refresh()
      } catch (e) {
        if (!controller.signal.aborted && e instanceof ApiError && [401, 403].includes(e.status))
          await refresh()
      } finally {
        busy = false
      }
    }
    const interval = setInterval(() => void tick(), 5000)
    return () => {
      clearInterval(interval)
      controller.abort()
    }
  }, [cursor, refresh])
}
