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
      <div className="grid gap-6 items-start md:grid-cols-2">
        <Practice />
        <Worksheet
          title="Shop owner pilot"
          steps={[
            'Start a shift with an empty drawer.',
            'Book a sample guest for a regular haircut.',
            'Check the guest in and start the haircut.',
            'Finish the visit. Find the price with one jar of clay.',
            'Take the exact amount in cash. Check the remaining stock.',
            'Count the drawer and finish the shift. Check that it balances.',
            'Repeat with a verified digital payment. Close the drawer with no cash.',
          ]}
        />
      </div>
      <a className="link" href="/device-check">
        Check the device separately
      </a>
    </main>
  )
}
