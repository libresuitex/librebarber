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
            Ask the owner to start from the{' '}
            <a
              className="link"
              href="https://github.com/LibreSuiteX/LibreBarber"
              target="_blank"
              rel="noreferrer"
            >
              project page
            </a>{' '}
            on a spare device. Use a fresh test shop and fictional details. Observe without giving hints.
            Record any help they ask for here.
          </p>
          <Worksheet title={worksheets[0].name} steps={worksheets[0].steps} />
        </>
      )}
    </details>
  )
}
