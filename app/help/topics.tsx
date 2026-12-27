'use client'
import { useState, useEffect } from 'react'
const issues = [
  [
    'No times available',
    'Open Calendar. Check Online booking controls and any emergency closures.',
    'Check that the service has an active barber on shift and a suitable chair.',
    'Open Book a cut and test another day.',
  ],
  [
    'Invalid request origin',
    'Copy the site address up to the end of the domain, including https://.',
    'In your host’s environment settings, set APP_ORIGIN to that address without a final slash.',
    'Restart or redeploy the site after saving. Open the exact address you saved.',
  ],
  [
    'I lost my authenticator',
    'Sign in using your password.',
    'Enter the recovery key in the code field. This turns off two-step sign-in.',
    'Open Account security and set it up again. If you lost both keys, contact the shop operator.',
  ],
  [
    'Reminder failed',
    'Open Settings and expand System health. Check Notification delivery.',
    'If email is off, ask your host to verify reminder settings and the sender address.',
    'For a confirmed visit within 24 hours, select Retry failed email once and check the result.',
  ],
  [
    'Payment interrupted',
    'Reconnect and check the visit and receipt before collecting again.',
    'Check the original transaction in the merchant account. A screenshot alone is insufficient.',
    'If records disagree, keep the reference private and ask the owner to review Requests & deposits.',
  ],
  [
    'Backup warning',
    'Check the backup computer is running and has free space.',
    'Ask the operator to run npm run backup from the shop folder and verify the files.',
    'Open System health and select Check again. Keep an encrypted copy on another device.',
  ],
  [
    'The shop stopped responding',
    'Check the internet connection and open the shop in another tab. Keep unfinished work open.',
    'If other sites work, ask the operator to check the host and database status.',
    'When service returns, check the calendar and receipts before repeating a booking or payment.',
  ],
]
export function Help() {
  const [selected, set] = useState('')
  useEffect(() => {
    if (location.hash === '#origin') set('Invalid request origin')
    if (location.hash === '#connection') set('The shop stopped responding')
  }, [])
  const issue = issues.find(([label]) => label === selected)
  return (
    <div className="stack">
      <label>
        What happened?
        <select value={selected} onChange={(e) => set(e.target.value)}>
          <option value="">Choose a problem</option>
          {issues.map(([label]) => (
            <option key={label}>{label}</option>
          ))}
        </select>
      </label>
      <div aria-live="polite">
        {issue && (
          <ol className="panel stack list-decimal list-inside">
            {issue.slice(1).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
