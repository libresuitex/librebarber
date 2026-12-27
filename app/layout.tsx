import { InstallProvider } from '@/components/install'
import type { Viewport } from 'next'
import { AppRuntime } from '@/components/app-runtime'
import type { Metadata } from 'next'
import '@fontsource-variable/manrope'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/800.css'
import './globals.css'
import './identity.css'
import './editorial.css'
import './workspace.css'
import './mobile.css'
import './refinement.css'
import { cookies, headers } from 'next/headers'
import { DataProvider } from '@/components/data-saver'
import { readBusiness } from '@/lib/read-business'
import { BusinessProvider } from '@/components/business-context'

export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const b = await readBusiness()
  const description = b.intro || 'Reserve a haircut at ' + b.name + '.'
  return {
    title: { default: b.name + ' | Book a haircut', template: '%s | ' + b.name },
    description,
    appleWebApp: { capable: true, title: b.name, statusBarStyle: 'default' },
    icons: { apple: '/app-icon/180?v=' + b.logo + b.primary.slice(1) + b.accent.slice(1) },
    robots: { index: false, follow: false },
    openGraph: { title: b.name, description },
  }
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  const b = await readBusiness()
  const pref = (await cookies()).get('lb-light')?.value
  const lean = pref === undefined ? (await headers()).get('save-data') === 'on' : pref === '1'
  const theme = {
    '--uc-blue': b.primary,
    '--uc-lime': b.accent,
    '--color-bronze': b.primary,
    '--color-brass': b.accent,
  } as React.CSSProperties
  return (
    <html
      suppressHydrationWarning
      data-currency={b.currency}
      data-zone={b.zone}
      lang={b.language === 'fil' ? 'fil' : 'en'}
      style={theme}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var root=document.documentElement,mode='auto';try{mode=localStorage.getItem('librebarber:appearance')}catch{}if(mode!=='light'&&mode!=='dark')mode='auto';root.dataset.appearance=mode;root.dataset.theme=mode==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):mode})()`,
          }}
        />
      </head>
      <body>
        <BusinessProvider value={b}>
          <DataProvider initial={lean}>
            <InstallProvider>
              <AppRuntime />
              <a className="skip" href="#main">
                {b.language === 'fil' ? 'Lumaktaw sa nilalaman' : 'Skip to content'}
              </a>
              {children}
            </InstallProvider>
          </DataProvider>
        </BusinessProvider>
      </body>
    </html>
  )
}

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: (await readBusiness()).primary, width: 'device-width', initialScale: 1 }
}
