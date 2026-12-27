import { api, useAction } from './ui'
import { useState } from 'react'
export function CatalogPhoto({
  item,
  revision,
  refresh,
  kind = 'portrait',
}: {
  item: { id: string; name: string; photo?: string }
  revision: number
  refresh: () => Promise<void>
  kind?: 'portrait' | 'service'
}) {
  const a = useAction()
  const [image, set] = useState('')
  function save(data: string | null) {
    void a.run(
      async () => {
        await api('shop-image', { kind, target: item.id, revision, image: data })
        set('')
        await refresh()
      },
      data ? 'Photo published.' : 'Photo removed.',
    )
  }
  return (
    <details className="catalog-photo">
      <summary>{kind === 'portrait' ? 'Barber portrait' : 'Haircut example'}</summary>
      <div className="stack smallgap">
        <p>
          Public photo for {item.name}. Publish only with permission. Use a PNG, JPEG or WebP up to 2 MB.
        </p>
        {(image || item.photo) && (
          <img
            width={96}
            height={96}
            src={image || '/shop-image/' + item.photo}
            alt={'Preview for ' + item.name}
          />
        )}
        <label>
          Choose photo
          <input
            key={item.photo || 'empty'}
            type="file"
            accept="image/png,image/webp,image/jpeg"
            disabled={a.busy}
            onChange={(e) => {
              set('')
              a.fail('')
              const file = e.target.files?.[0]
              if (!file) return
              if (file.size > 2097152) {
                a.fail('Choose a photo under 2 MB.')
                return
              }
              const reader = new FileReader(),
                input = e.currentTarget
              reader.onload = () => {
                if (input.files?.[0] === file) set(String(reader.result))
              }
              reader.onerror = () => a.fail('Choose another file.')
              reader.readAsDataURL(file)
            }}
          />
        </label>
        <div className="row flex-wrap">
          {image && (
            <button type="button" className="btn small" disabled={a.busy} onClick={() => save(image)}>
              Publish photo
            </button>
          )}
          {item.photo && (
            <button type="button" className="link" disabled={a.busy} onClick={() => save(null)}>
              Remove published photo
            </button>
          )}
        </div>
        {a.feedback}
      </div>
    </details>
  )
}
