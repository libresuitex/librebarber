import { staffAccess } from '@/lib/admin'
import { setDigest } from '@/lib/digest'
import { returnPreference } from '@/lib/returns'
import { checkRelease } from '@/lib/updates'
import { financialOwner } from '@/lib/finance'
import { catalogSnapshot } from '@/lib/db'
import { installation } from '@/lib/installation'
import { staffSearch } from '@/lib/staff-search'
import { incident } from '@/lib/incidents'
import { sessions } from '@/lib/sessions'
import { reauthenticate } from '@/lib/auth'
import { factor } from '@/lib/factor'
import { privacy } from '@/lib/privacy'
import { cleanup } from '@/lib/cleanup'
import { onlinePause } from '@/lib/online-pause'
import { operations } from '@/lib/operations'
import { changes } from '@/lib/changes'
import { interrupt } from '@/lib/interruptions'
import { pair, screen, kiosk, arrival } from '@/lib/lobby'
import { handover } from '@/lib/day'
import { directory, configureClub, cutPhoto, details } from '@/lib/customers'
import { stockReport, inventory, inventoryPhoto, movements } from '@/lib/inventory'
import { pos } from '@/lib/pos'
import { finance, recordFinance } from '@/lib/finance'
import { launch } from '@/lib/launch'
import { practice } from '@/lib/setup-preview'
import { pushPreferences } from '@/lib/push'
import { isIP } from 'node:net'
import { portability } from '@/lib/portability'
import { shopImage } from '@/lib/shop-image'
import { NextRequest, NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { auth, asset, identity, setCookie, throttle } from '@/lib/auth'
import { check, local, Problem, type Input } from '@/lib/db'
import { reserve } from '@/lib/reservations'
import { configure, dashboard, retryReminders } from '@/lib/admin'
import { runMaintenance } from '@/lib/maintenance'
export const runtime = 'nodejs'
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
export async function POST(req: NextRequest, context: { params: Promise<{ action: string }> }) {
  try {
    const { action } = await context.params,
      origin = req.headers.get('origin')
    check(
      origin &&
        (origin === process.env.APP_ORIGIN ||
          (local() && /^http:\/\/(localhost|127\.0\.0\.1):3000$/.test(origin))) &&
        req.headers.get('content-type') === 'application/json' &&
        (req.headers.get('x-librebarber') ?? req.headers.get('x-urban')) === '1',
      'Invalid request origin.',
    )
    const limit =
      action === 'client-details'
        ? 510000
        : action === 'inventory'
          ? 220000
          : ['upload', 'shop-image'].includes(action)
            ? 2900000
            : action === 'business-data'
              ? 65536
              : 16384
    check(Number(req.headers.get('content-length')) <= limit, 'Request too large.', 413)
    const raw = await req.text()
    check(raw.length <= limit, 'Request too large.', 413)
    const b = JSON.parse(raw) as Input
    check(b && typeof b === 'object' && !Array.isArray(b), 'Invalid request.', 400)
    // Only trust a client address overwritten by the configured reverse proxy.
    const ip = process.env.NETLIFY
      ? req.headers.get('x-nf-client-connection-ip')
      : process.env.TRUST_PROXY_IP === 'true'
        ? req.headers.get('x-real-ip')
        : null
    await throttle(ip && isIP(ip) ? ip : 'local', action)
    if (action === 'screen') return json(await screen(b))
    const who = await identity()
    if (action === 'return-preference') return json(await returnPreference(who.uid, b))
    if (action === 'updates') {
      const demo = await catalogSnapshot(async (t, p) => {
        await financialOwner(t, who.uid)
        return p.shop.demo
      })
      return json(demo ? { status: 'demo' } : await checkRelease())
    }
    if (action === 'installation') return json(await installation(who.uid))
    if (action === 'staff-access') return json(await staffAccess(who.uid, b))
    if (action === 'staff-search') return json(await staffSearch(b, who.uid))
    if (action === 'sessions') return json(await sessions(who.uid, b))
    if (action === 'factor' && b.mode === 'start') await reauthenticate(who.uid, b.password)
    if (action === 'factor') return json(await factor(who.uid, b))
    if (action === 'privacy') return json(await privacy(who.uid, b))
    if (action === 'cleanup') return json(await cleanup(who.uid, b))
    if (action === 'online-pause') return json(await onlinePause(who.uid, b))
    if (action === 'daily-digest') return json(await setDigest(who.uid, b.enabled))
    if (action === 'operations') return json(await operations(who.uid))
    if (action === 'changes') return json({ cursor: await changes(who.uid) })
    if (action === 'interrupt') return json(await interrupt(who.uid, b))
    if (action === 'arrival') return json(await arrival(b, who))
    if (action === 'kiosk') {
      check(!who.uid, 'Use a signed out browser for the kiosk.')
      return json(await kiosk(b))
    }
    if (action === 'pair') return json(await pair(who.uid, b))
    if (action === 'client-details') return json(await details(who.uid, b))
    if (action === 'cut-photo') return json(await cutPhoto(who.uid, b))
    if (action === 'club') return json(await configureClub(who.uid, b))
    if (action === 'directory') return json(await directory(who.uid, b))
    if (action === 'inventory-report') return json(await stockReport(who.uid))
    if (action === 'inventory-history') return json(await movements(who.uid, b))
    if (action === 'inventory-photo') return json(await inventoryPhoto(who.uid, b))
    if (action === 'inventory') return json(await inventory(who.uid, b))
    if (action === 'handover') return json(await handover(who.uid, b))
    if (action === 'pos') return json(await pos(who.uid, b))
    if (action === 'finance-record') return json(await recordFinance(who.uid, b))
    if (action === 'finance') return json(await finance(who.uid, b))
    if (action === 'setup-launch') return json(await launch(b, who.uid))
    if (action === 'setup-practice') return json(await practice(b, who.uid))
    if (action === 'push') return json(await pushPreferences(who.uid, b))
    if (action === 'business-data') return json(await portability(b, who.uid))
    if (action === 'shop-image') return json(await shopImage(b, who.uid))
    if (action === 'maintenance-job') {
      check(
        process.env.MAINTENANCE_JOB_SECRET &&
          req.headers.get('authorization') === 'Bearer ' + process.env.MAINTENANCE_JOB_SECRET,
        'Access denied.',
      )
      return json(await runMaintenance())
    }
    if (
      ['signup', 'login', 'logout', 'profile', 'invite', 'reset', 'recover', 'password'].includes(action)
    )
      return json(await auth(action, b, who.uid))
    if (['upload', 'qr'].includes(action)) return json(await asset(action, b, who))
    if (action === 'reminder-retry') return json(await retryReminders(who.uid, b.id))
    if (['calendar', 'admin', 'requests'].includes(action))
      return json(await dashboard(action, b, who.uid))
    if (
      [
        'business',
        'owner-name',
        'setup-policy',
        'owner-shifts',
        'setup-hours',
        'member',
        'shift',
        'period',
        'chair',
        'settings',
        'service',
        'hours',
        'schedule-preview',
      ].includes(action)
    )
      return json(await configure(action, b, who.uid))
    const data = await reserve(action, b, who)
    if ('token' in data && typeof data.token === 'string' && action !== 'replace')
      await setCookie('guest', data.token, 90)
    return json(data)
  } catch (e) {
    if (e instanceof Problem && e.status >= 500) await incident((await context.params).action)
    if (e instanceof Problem) return json({ error: e.message }, e.status)
    if (e instanceof ZodError || e instanceof SyntaxError)
      return json({ error: 'Check the required fields and try again.' }, 422)
    const code = (e as { code?: string }).code
    if (code && ['23505', '23P01', '23514', '23503'].includes(code))
      return json({ error: 'That change conflicts with existing records. Refresh and try again.' }, 409)
    await incident((await context.params).action)
    return json({ error: 'Unable to complete this request. Check your connection and retry.' }, 503)
  }
}
