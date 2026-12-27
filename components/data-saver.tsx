'use client'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { useWords } from './words'

const DataSaver = createContext({ lean: false, toggle: () => {} })
export const useDataSaver = () => useContext(DataSaver).lean
export function DataProvider({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [lean, set] = useState(initial)
  function toggle() {
    set(!lean)
    try {
      document.cookie = 'lb-light=' + (lean ? '0' : '1') + '; Path=/; Max-Age=31536000; SameSite=Lax'
    } catch {
      /* This page still works with cookies disabled. */
    }
  }
  return <DataSaver.Provider value={{ lean, toggle }}>{children}</DataSaver.Provider>
}
export function DataButton() {
  const words = useWords()
  const { lean, toggle } = useContext(DataSaver)
  return (
    <button type="button" aria-pressed={lean} onClick={toggle}>
      {words('Data saver')} · {words(lean ? 'On' : 'Off')}
    </button>
  )
}
