'use client'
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
          <Worksheet
            title="First day setup"
            steps={[
              'Find the setup guide from the LibreBarber project page.',
              'Choose a test installation and reach the sign-in screen.',
              'Sign in as the test owner. Find the shop setup guide.',
              'Set a fictional name, opening hours and service price.',
              'Add a barber and verify a time appears on the customer booking page.',
              'Check a sample booking on the staff calendar. Leave real payments switched off.',
            ]}
          />
        </>
      )}
    </details>
  )
}
