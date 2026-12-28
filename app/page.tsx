import { redirect } from 'next/navigation'
import { hasDatabase, catalogSnapshot } from '@/lib/db'
import { publicInfo } from '@/lib/reservations'
import { Home } from '@/components/home'
import type { Catalog } from '@/lib/model'
export const dynamic = 'force-dynamic'
export default async function Page() {
  if (!hasDatabase && process.env.NETLIFY && process.env.CONTEXT === 'production') redirect('/install')
  let catalog
  try {
    if (hasDatabase) catalog = await catalogSnapshot(async (_, p) => publicInfo(p))
  } catch {}
  return <Home initial={catalog as Catalog | undefined} />
}
