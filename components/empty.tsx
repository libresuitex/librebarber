import { Tray } from '@phosphor-icons/react/dist/ssr/Tray'
import type { ReactNode } from 'react'
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <Tray aria-hidden size={32} weight="duotone" />
      <strong>{title}</strong>
      {children}
    </div>
  )
}
