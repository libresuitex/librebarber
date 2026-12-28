import { useState } from 'react'
const steps = [
  [
    'Protect the original',
    'Keep bookings paused. Save a separate copy of the snapshot and confirm you have the original session secret and a separate Auth backup.',
  ],
  [
    'Prepare an empty database',
    'Use a separate recovery server. Put its connection in RESTORE_DATABASE_URL in .env.restore on the recovery computer. Keep the live database unchanged.',
  ],
  [
    'Restore the snapshot',
    'From the project folder run npm run restore:guide. Check the host and empty database name before confirming. Compare the restored counts.',
  ],
  [
    'Restore access and images',
    'Restore Supabase Auth separately and use the private image command printed by the guide. Check the original session secret is configured on the recovery server.',
  ],
  [
    'Test privately',
    'Sign in as owner, check staff access and compare bookings, receipt totals and private images. Keep public bookings off until the owner approves.',
  ],
]
export function RecoveryPlan() {
  const [at, set] = useState(0)
  return (
    <details className="panel">
      <summary>Walk through recovery</summary>
      <div className="stack mt-4">
        <small>Instructions only · No database changes</small>
        <div aria-live="polite">
          <strong>
            {at + 1} of {steps.length} · {steps[at][0]}
          </strong>
          <p>{steps[at][1]}</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <button className="link" disabled={!at} onClick={() => set(at - 1)}>
            Previous step
          </button>
          <button className="btn small secondary" onClick={() => set((at + 1) % steps.length)}>
            {at === steps.length - 1 ? 'Review from start' : 'Next step'}
          </button>
        </div>
      </div>
    </details>
  )
}
