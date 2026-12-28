import { Help } from './topics'
export const metadata = { title: 'Shop troubleshooting', robots: { index: false } }
export default function Page() {
  return (
    <main id="main" className="wrap narrow stack py-8">
      <h1>Shop troubleshooting</h1>
      <p>Choose the problem you see. Keep passwords and customer details private.</p>
      <Help />
      <a className="link" href="https://libresuitex.github.io/LibreBarber-Docs/">
        Installation guide
      </a>
      <a className="link" href="/">
        Return to the shop
      </a>
    </main>
  )
}
