'use client'
import { useWords } from '@/components/words'
import { useState, useEffect } from 'react'
export const issues = [
  [
    'Set up a new shop',
    'Open the installation guide and connect a new database.',
    'Verify your email and use the owner setup code.',
    'Open Settings and run a practice booking before sharing the link.',
  ],
  [
    'Add a walk-in',
    'Open Calendar and choose Add a walk-in.',
    'Select the haircut and check the suggested start.',
    'Confirm the guest details and check the appointment appears once.',
  ],
  [
    'A barber is absent',
    'In Calendar open Emergency closure or barber absence.',
    'Choose the date and barber. Review affected appointments.',
    'Offer a replacement. Wait for each guest to accept the change.',
  ],
  [
    'Close the register',
    'Open Checkout. Review unpaid visits and pending receipts.',
    'Count the drawer and enter the actual total.',
    'Review discrepancies before closing. Open Reports to check the day.',
  ],
  [
    'No reminder received',
    'Check the appointment is confirmed and the reminder was requested.',
    'Check the email address and spam folder.',
    'Ask the owner to review Notification delivery under System health.',
  ],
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
  const words = useWords()
  const [selected, set] = useState('')
  useEffect(() => {
    if (location.hash === '#origin') set('Invalid request origin')
    if (location.hash === '#connection') set('The shop stopped responding')
  }, [])
  const [query, search] = useState('')
  const matches = issues.filter((row) =>
    query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((term) => [...row, ...row.map(words)].join(' ').toLowerCase().includes(term)),
  )
  const issue = issues.find(([label]) => label === selected)
  return (
    <main id="main" className="wrap narrow stack py-8">
      <h1>{words('Shop troubleshooting')}</h1>
      <p>{words('Choose the problem you see. Keep passwords and customer details private.')}</p>
      <div className="stack">
        <label>
          {words('Search help')}
          <input
            type="search"
            value={query}
            placeholder={words('Try deposit or walk-in')}
            onChange={(e) => {
              search(e.target.value)
              set('')
            }}
          />
        </label>
        {query.trim() && (
          <div className="stack smallgap">
            <p role="status">
              {words(matches.length ? 'Matching topics' : 'No matches. Try a shorter word.')}
            </p>
            {matches.map(([label]) => (
              <button
                type="button"
                key={words(label)}
                className="link self-start"
                onClick={() => set(label)}
              >
                {words(label)}
              </button>
            ))}
          </div>
        )}
        <label>
          {words('What happened?')}
          <select value={selected} onChange={(e) => set(e.target.value)}>
            <option value="">{words('Choose a problem')}</option>
            {issues.map(([label]) => (
              <option key={words(label)}>{words(label)}</option>
            ))}
          </select>
        </label>
        <div aria-live="polite">
          {issue && (
            <ol className="panel stack list-decimal list-inside">
              {issue.slice(1).map((step) => (
                <li key={words(step)}>{words(step)}</li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <a className="link" href="https://libresuitex.github.io/LibreBarber-Docs/">
        {words('Installation guide')}
      </a>
      <a className="link" href="/">
        {words('Return to the shop')}
      </a>
    </main>
  )
}
