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

  const key = 'first-day:' + uid
  const [index, go] = useState(() => {
    try {
      return Math.min(steps.length, Math.max(0, parseInt(localStorage.getItem(key) || '0') || 0))
    } catch {
      return 0
    }
  })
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
        {step ? (
          <>
            <strong>{step[0]}</strong>
            <p>{step[1]}</p>
            <Link className="link" href={'/staff/' + step[2]}>
              {step[3]}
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
