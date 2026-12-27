import { db, demo, hasDatabase, live } from '@/lib/db'

export const dynamic = 'force-dynamic'
const status = (code: number) =>
  new Response(null, { status: code, headers: { 'Cache-Control': 'no-store' } })

async function readiness() {
  if (!process.env.APP_ORIGIN || (process.env.SESSION_SECRET?.length ?? 0) < 32) return 'settings'
  if (
    live() &&
    !(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY)
  )
    return 'settings'
  if (!hasDatabase) return 'database'
  try {
    const [shop] = await db.begin('read only', async (tx) => {
      await tx`set local statement_timeout='2s'`
      return tx`select demo, current_user='urban_runtime' as restricted from uc.shop where id=1 and profile is not null`
    })
    if (!shop || (live() && (!shop.restricted || shop.demo)) || (demo() && !shop.demo)) return 'database'
    return 'ready'
  } catch {
    return 'database'
  }
}

export async function GET(request: Request, context: { params: Promise<{ probe: string }> }) {
  const { probe } = await context.params
  if (probe === 'live') return status(204)
  if (probe === 'ready') return status((await readiness()) === 'ready' ? 204 : 503)
  if (probe !== 'setup') return status(404)

  // Only the public guide needs this signal. Never send settings, credentials or database errors.
  const docs = 'https://libresuitex.github.io'
  if (request.headers.get('origin') !== docs) return status(404)
  const site = new URL(request.url).searchParams.get('site')
  const result = !live()
    ? 'mode'
    : !site || site !== process.env.APP_ORIGIN
      ? 'origin'
      : await readiness()
  return Response.json(
    { librebarber: 1, result },
    {
      headers: { 'Access-Control-Allow-Origin': docs, 'Cache-Control': 'no-store', Vary: 'Origin' },
    },
  )
}
