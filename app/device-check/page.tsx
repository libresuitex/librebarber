import { worksheets } from '@/lib/pilot-steps'
import { Worksheet } from '@/components/trial'
export const metadata = { title: 'Device check', robots: { index: false } }
export default function Page() {
  return (
    <main className="narrow stack wrap py-8" id="main">
      <p>
        Use a test shop with fictional records. Keep this tab open and complete each task in a second
        tab. Skip anything you cannot verify.
      </p>
      <Worksheet device title={worksheets[2].name} steps={worksheets[2].steps} />
      <a className="link" href="/" target="_blank" rel="noreferrer">
        Open shop in another tab
      </a>
    </main>
  )
}
