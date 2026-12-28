import { useRouter } from 'next/navigation'
import { useWords } from '@/components/words'
import { ShiftPanel } from './shift-tools'
import { useState } from 'react'
import Link from 'next/link'
const steps = [
  [
    'Check your shop',
    'Open guided setup. Review hours and run the practice booking before sharing the link.',
    'setup',
    'Open setup',
  ],
  [
    'Open the register',
    'Count the cash you start with. Enter that amount when you open your shift.',
    'pos',
    'Go to checkout',
  ],
  [
    'Welcome a customer',
    'Choose a visit below or add a walk-in. Check them in, start the service and mark it complete.',
    'calendar',
    'View schedule',
  ],
  [
    'Record the payment',
    'Choose the completed visit. Check the deposit and amount due before recording payment.',
    'pos',
    'Take payment',
  ],
  [
    'Finish the day',
    'Count the drawer, close the shift and compare your totals in Reports.',
    'reports',
    'Review reports',
  ],
]
export function FirstDay({ uid }: { uid: string }) {
  const words = useWords()
  const router = useRouter()

  const key = 'first-day:' + uid
  const [index, go] = useState(() => {
    try {
      return Math.min(steps.length, Math.max(0, parseInt(localStorage.getItem(key) || '0') || 0))
    } catch {
      return 0
    }
  })
  const [blocked, warn] = useState(false)
  const step = steps[index]
  function move(i: number) {
    go(i)
    try {
      localStorage.setItem(key, String(i))
    } catch {
      /* optional progress */
    }
  }
  return (
    <ShiftPanel
      title={words('First day guide')}
      status={
        <>
          {index} {words('of')} {steps.length}
        </>
      }
    >
      <div className="stack" aria-live="polite">
        <button
          className="link self-start"
          onClick={() => {
            try {
              sessionStorage.setItem(tourKey(uid), '0')
              router.push('/staff/settings')
            } catch {
              warn(true)
            }
          }}
        >
          {words('Start guided tour')}
        </button>
        <small>
          {words(
            'Follow the tour with your real tools. For sample transactions, use the practice shift.',
          )}
        </small>
        {blocked && <p role="alert">{words('Allow tab storage to start the tour.')}</p>}
        {step ? (
          <>
            <strong>{words(step[0])}</strong>
            <p>{words(step[1])}</p>
            <Link className="link" href={'/staff/' + step[2]}>
              {words(step[3])}
            </Link>
            <div className="flex gap-4">
              {index > 0 && <button onClick={() => move(index - 1)}>{words('Previous tip')}</button>}
              <button className="btn small secondary" onClick={() => move(index + 1)}>
                {words('Mark tip done')}
              </button>
            </div>
          </>
        ) : (
          <>
            <strong>{words('Guide complete')}</strong>
            <button className="link" onClick={() => move(0)}>
              {words('Restart guide')}
            </button>
          </>
        )}
      </div>
    </ShiftPanel>
  )
}

// The tour follows the owner across staff pages. Advancing it never writes shop data.
const stops = [
  [
    'settings',
    'Check the installation',
    'Open System health and check for warnings. Resolve any connection issue before opening.',
  ],
  [
    'pos',
    'Open the register',
    'Count the starting cash and open the drawer. Skip this action if a shift is already open.',
  ],
  [
    'calendar',
    'Welcome a customer',
    'Find a confirmed visit and check it in. Start the cut when the chair is ready. Mark it complete only after service.',
  ],
  [
    'requests',
    'Review deposits',
    'Match the amount and reference against your merchant account before approving any claim.',
  ],
  [
    'pos',
    'Record the payment',
    'Choose the completed visit. Check the deposit and amount due before recording payment.',
  ],
  [
    'reports',
    'Finish the day',
    'Compare the counted cash with the report. Resolve differences before handing over.',
  ],
]
function tourKey(uid: string) {
  return 'librebarber:tour:' + uid
}
export function DayTour({ uid, section }: { uid: string; section: string }) {
  const words = useWords()
  const router = useRouter()
  const [index, set] = useState(() => {
    try {
      const value = sessionStorage.getItem(tourKey(uid))
      return value === null ? -1 : Number(value)
    } catch {
      return -1
    }
  })
  const stop = stops[index]
  if (!stop) return null
  function move(i: number) {
    try {
      if (i < 0) sessionStorage.removeItem(tourKey(uid))
      else sessionStorage.setItem(tourKey(uid), String(i))
    } catch {
      return
    }
    set(i)
    if (i >= 0 && section !== stops[i][0]) router.push('/staff/' + stops[i][0])
  }
  return (
    <aside className="panel stack smallgap" aria-label={words('First day tour')}>
      <div className="row">
        <strong>
          {words('First day tour')} · {index + 1} / {stops.length}
        </strong>
        <button className="link" onClick={() => move(-1)}>
          {words('End tour')}
        </button>
      </div>
      <progress
        className="w-full"
        value={index + 1}
        max={stops.length}
        aria-label={words('Tour progress')}
      />
      <div aria-live="polite">
        <h2>{words(stop[1])}</h2>
        <p>{words(stop[2])}</p>
      </div>
      <div className="row">
        {index > 0 && (
          <button className="link" onClick={() => move(index - 1)}>
            {words('Back')}
          </button>
        )}
        {section !== stop[0] ? (
          <button className="btn small" onClick={() => move(index)}>
            {words('Resume tour')}
          </button>
        ) : (
          <button
            className="btn small"
            onClick={() => move(index === stops.length - 1 ? -1 : index + 1)}
          >
            {words(index === stops.length - 1 ? 'Finish tour' : 'Next stop')}
          </button>
        )}
      </div>
    </aside>
  )
}
