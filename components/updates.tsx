import { useLoad } from './ui'
import type { checkRelease } from '@/lib/updates'
import { version } from '../package.json'
export function Updates() {
  const l = useLoad<Awaited<ReturnType<typeof checkRelease>> | { status: 'demo' }>('updates')
  const data = l.data
  return (
    <div className="stack smallgap">
      <b>LibreBarber · {version}</b>
      <p role="status">
        {l.error
          ? 'Could not check for updates.'
          : !data
            ? 'Checking for releases…'
            : data.status === 'demo'
              ? 'Release checks are off in the local demo.'
              : data.status === 'none'
                ? 'No public release found.'
                : data.status === 'offline'
                  ? 'Update check unavailable.'
                  : data.status === 'current'
                    ? 'No newer stable version found.'
                    : 'Update available · ' + data.tag}
      </p>
      <a
        href="https://github.com/libresuitex/librebarber/releases"
        className="link"
        target="_blank"
        rel="noreferrer"
      >
        Read release notes
      </a>
      <a
        className="link"
        target="_blank"
        rel="noreferrer"
        href="https://github.com/libresuitex/librebarber/blob/main/docs/self-hosting.md#upgrade-a-tracked-shop"
      >
        Plan a safe upgrade
      </a>
    </div>
  )
}
