'use client'
import { worksheets } from '@/lib/pilot-steps'
import { useState } from 'react'
import { Worksheet } from '@/components/trial'
export function FirstRun() {
  const [show, set] = useState(false)
  return (
    <details
      className="panel"
      onToggle={(e) => {
        if (e.currentTarget.open) set(true)
      }}
    >
      <summary>Optional installation and setup check</summary>
      {show && (
        <>
          <p>
            Use a fresh test installation. Keep this worksheet open on a separate device so restarting
            the test shop won’t erase your answers.
          </p>
          <Worksheet title={worksheets[0].name} steps={worksheets[0].steps} />
        </>
      )}
    </details>
  )
}
