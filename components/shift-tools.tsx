import { useWords } from './words'
import { createContext, useContext, useId, useState, type ReactNode } from 'react'
const Expanded = createContext<{ id: string; toggle: (id: string) => void }>({
  id: '',
  toggle: () => {},
})
export function ShiftTools({ children }: { children: ReactNode }) {
  const [id, set] = useState('')
  return (
    <Expanded.Provider value={{ id, toggle: (next) => set(next === id ? '' : next) }}>
      <div className="shift-tools">{children}</div>
    </Expanded.Provider>
  )
}
export function ShiftPanel({
  title,
  status,
  children,
}: {
  title: string
  status: ReactNode
  children: ReactNode
}) {
  const { id, toggle } = useContext(Expanded)
  const panel = useId()
  const words = useWords()
  return (
    <>
      <button
        type="button"
        aria-expanded={id === panel}
        aria-controls={panel}
        onClick={() => toggle(panel)}
      >
        {words(title)}
        <span>{status}</span>
      </button>
      <div id={panel} hidden={id !== panel} role="region" aria-label={words(title)}>
        {children}
      </div>
    </>
  )
}
