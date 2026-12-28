import { Timing } from './timing'
import { Drills } from './drills'
import { worksheets } from '@/lib/pilot-steps'
import { PilotReview } from './review'
import { FirstRun } from './first-run'
import { Worksheet } from '@/components/trial'
import { Practice } from './practice'
export const metadata = { title: 'Shop owner pilot', robots: { index: false } }
export default function Page() {
  return (
    <main className="wrap stack py-8" id="main">
      <p>Owner practice · Fictional shift</p>
      <p>
        Ask a shop owner to try each task without instructions. Record any help you give. Repeat blocked
        or skipped tasks after fixes. Nothing here changes bookings, stock or payments.
      </p>
      <FirstRun />
      <Timing />
      <div className="grid gap-6 items-start md:grid-cols-2">
        <div className="stack">
          <Practice />
          <Drills />
        </div>
        <Worksheet title={worksheets[1].name} steps={worksheets[1].steps} />
      </div>
      <a className="link" href="/device-check">
        Check the device separately
      </a>
      <PilotReview />
    </main>
  )
}
