import { useWords } from '@/components/words'
import { useLoad } from './ui'
import type { checkRelease } from '@/lib/updates'
import metadata from '../package.json'
export function Updates() {
  const words = useWords()

  const l = useLoad<Awaited<ReturnType<typeof checkRelease>> | { status: 'demo' }>('updates')
  const data = l.data
  return (
    <div className="stack smallgap">
      <b>LibreBarber · {metadata.version}</b>
      <p role="status">
        {l.error
          ? words('Could not check for updates.')
          : !data
            ? words('Checking for releases…')
            : data.status === 'demo'
              ? words('Release checks are off in the local demo.')
              : data.status === 'none'
                ? words('No public release found.')
                : data.status === 'offline'
                  ? words('Update check unavailable.')
                  : data.status === 'current'
                    ? words('No newer stable version found.')
                    : words('Update available · ') + data.tag}
      </p>
      <a
        href="https://github.com/libresuitex/librebarber/releases"
        className="link"
        target="_blank"
        rel="noreferrer"
      >
        {words('Read release notes')}
      </a>
      <a
        className="link"
        target="_blank"
        rel="noreferrer"
        href="https://github.com/libresuitex/librebarber/blob/main/docs/self-hosting.md#upgrade-a-tracked-shop"
      >
        {words('Plan a safe upgrade')}
      </a>
    </div>
  )
}
