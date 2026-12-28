import info from './release-info.json'
import { z } from 'zod'
export const installed = info.version
const pattern = /^v?(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/
export function newer(tag: string, base = installed) {
  const parts = (s: string) => pattern.exec(s)?.slice(1).map(Number)
  const next = parts(tag),
    current = parts(base)
  if (!next || !current) return null
  for (let i = 0; i < 3; i++) if (next[i] !== current[i]) return next[i] > current[i]
  return false
}
const manifest = z.object({
  stable: z.literal(true),
  version: z.string(),
  migrations: z
    .array(
      z.object({
        name: z.string().regex(/^\d+[\w-]*\.sql$/),
        checksum: z.string().regex(/^[a-f0-9]{64}$/),
      }),
    )
    .min(1)
    .max(2000),
})
export function migrationPlan(input: unknown, tag: string) {
  const parsed = manifest.safeParse(input)
  if (!parsed.success || parsed.data.version !== tag.replace(/^v/, '')) return null
  const list = parsed.data.migrations
  if (list.some((m, i) => i > 0 && list[i - 1].name >= m.name)) return null
  if (info.migrations.some((m, i) => m.name !== list[i]?.name || m.checksum !== list[i].checksum))
    return null
  return list.slice(info.migrations.length).map((m) => m.name)
}
const repo = 'libresuitex/librebarber'
const github = 'https://api.github.com/repos/' + repo
const release = z.object({
  tag_name: z.string().regex(pattern),
  prerelease: z.literal(false),
  draft: z.literal(false),
  body: z.string().nullish(),
})
const commit = z.object({ sha: z.string().regex(/^[0-9a-f]{40}$/) })
export async function checkRelease(request = fetch, fresh = false) {
  const signal = AbortSignal.timeout(7000)
  const read = (url: string) =>
    request(url, {
      headers: { Accept: 'application/json' },
      signal,
      redirect: 'error',
      ...(fresh ? { cache: 'no-store' as const } : { next: { revalidate: 21600 } }),
    })
  const offline = { status: 'offline' } as const
  try {
    const res = await read(github + '/releases/latest')
    if (res.status === 404) return { status: 'none' } as const
    if (!res.ok) return offline
    const data = release.parse(await res.json())
    const tag = data.tag_name
    const notes = (data.body || '').trim().slice(0, 4000)
    if (!newer(tag) && (info.stable || newer(installed, tag)))
      return { status: 'current', tag, notes } as const
    async function sha(ref: string) {
      try {
        const result = await read(github + '/commits/' + ref)
        return result.ok ? commit.parse(await result.json()).sha : null
      } catch {
        return null
      }
    }
    const [target, main] = await Promise.all([sha(tag), sha('main')])
    let pending: string[] | null = null
    if (target) {
      try {
        const file = await read(
          'https://raw.githubusercontent.com/' + repo + '/' + target + '/lib/release-info.json',
        )
        if (file.ok) pending = migrationPlan(await file.json(), tag)
      } catch {
        /* Keep the notes available but block unverified upgrades. */
      }
    }
    return {
      status: 'available',
      tag,
      notes,
      target,
      onMain: !!target && target === main,
      pending,
    } as const
  } catch {
    return offline
  }
}
