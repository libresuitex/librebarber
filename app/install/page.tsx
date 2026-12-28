import { Progress } from './progress'
export const metadata = { title: 'Install LibreBarber' }
export default function Page() {
  return (
    <main className="wrap narrow stack py-8" id="main">
      <h1>Connect your new shop</h1>
      <p>
        Use an empty Supabase project. Already running a shop?{' '}
        <a className="link" href="/help">
          Get help instead
        </a>
        .
      </p>
      <Progress>
        <>
          <h2 id="install-title-0">1. Prepare Supabase</h2>
          <a className="btn" href="/install/database" download>
            Download database setup
          </a>
          <ol className="list-decimal list-inside stack smallgap">
            <li>Open the downloaded file in a text editor. Copy everything.</li>
            <li>
              In{' '}
              <a className="link" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                Supabase
              </a>
              , open your new project. Choose <b>SQL Editor</b> and paste into a blank query. Keep row
              security on.
            </li>
            <li>
              Click <b>Run</b> once. Save the <code>app_password</code> result privately. If it is
              missing, stop and check the guide.
            </li>
          </ol>
        </>
        <>
          <h2 id="install-title-1">2. Connect Netlify</h2>
          <a className="btn" download href="/install/settings">
            Download offline settings helper
          </a>
          <p>
            Open the downloaded file on your computer. Follow the five prompts to prepare your Netlify
            settings. Prefer to enter them manually?
          </p>
          <a className="link" href="https://libresuitex.github.io/LibreBarber-Docs/#online/6">
            Enter your server settings
          </a>
        </>
        <>
          <h2 id="install-title-2">3. Sign in as owner</h2>
          <p>
            Continue with{' '}
            <a className="link" href="https://libresuitex.github.io/LibreBarber-Docs/#online/7">
              steps 7 to 9
            </a>{' '}
            to verify your email and claim your shop. Keep live bookings and payments off during setup.
          </p>
        </>
      </Progress>
    </main>
  )
}
