import { Worksheet } from '@/components/trial'
export const metadata = { title: 'Device check', robots: { index: false } }
export default function Page() {
  return (
    <main className="narrow stack wrap py-8" id="main">
      <p>
        Use a test shop with fictional records. Keep this tab open and complete each task in a second
        tab. Skip anything you cannot verify.
      </p>
      <Worksheet
        device
        title="Device check"
        steps={[
          'Install the shop from the browser. Launch it from the new icon.',
          'Increase text size and select a service without scrolling sideways.',
          'Use a screen reader to choose an appointment time and hear the selected date.',
          'Open the keyboard and enter a sample name. Check that you can still reach Continue.',
          'Scan the lobby code and check in with a test appointment.',
          'Turn on Data saver in the footer. Go offline before submitting. Reconnect and check the schedule.',
          'Receive a test reminder on a consenting device, open it and disable reminders.',
          'Close the app and reopen it. Confirm you can reach your bookings.',
        ]}
      />
      <a className="link" href="/" target="_blank" rel="noreferrer">
        Open shop in another tab
      </a>
    </main>
  )
}
