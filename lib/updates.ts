import metadata from '../package.json'

export const installed = metadata.version
export function newer(tag: string, base = installed) {
  const parts = (s: string) =>
    /^v?(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.exec(s)?.slice(1).map(Number)
  const next = parts(tag),
    current = parts(base)
  if (!next || !current) return null
  for (let i = 0; i < 3; i++) if (next[i] !== current[i]) return next[i] > current[i]
  return false
}
export async function checkRelease(request = fetch) {
  try {
    const res = await request('https://api.github.com/repos/libresuitex/librebarber/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(4000),
      redirect: 'error',
      next: { revalidate: 21600 },
    })
    if (res.status === 404) return { status: 'none' } as const
    if (res.ok) {
      const data = await res.json()
      const available = typeof data.tag_name === 'string' ? newer(data.tag_name) : null
      if (available !== null && !data.draft && !data.prerelease)
        return { status: available ? 'available' : 'current', tag: String(data.tag_name) } as const
    }
  } catch {
    /* Offline shops can still use all other tools. */
  }
  return { status: 'offline' } as const
}
