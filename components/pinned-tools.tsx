import { useState } from 'react'
const tools = [
  ['Requests', 'requests'],
  ['Checkout', 'pos'],
  ['Team', 'team'],
  ['Inventory', 'inventory'],
  ['Reports', 'reports'],
  ['Settings', 'settings'],
]
export function PinnedTools({ uid }: { uid: string }) {
  const key = 'librebarber:shortcuts:' + uid
  const [pins, set] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(stored) ? stored : []
    } catch {
      return []
    }
  })
  const [temporary, warn] = useState(false)
  return (
    <div className="flex flex-wrap gap-4 items-start">
      {tools
        .filter(([, slug]) => pins.includes(slug))
        .map(([label, slug]) => (
          <a className="link" key={slug} href={'/staff/' + slug}>
            {label}
          </a>
        ))}
      <details>
        <summary>Pin tools</summary>
        <div className="stack smallgap mt-4">
          {tools.map(([label, slug]) => (
            <label key={slug} className="check">
              <input
                type="checkbox"
                checked={pins.includes(slug)}
                onChange={(e) => {
                  const next = e.target.checked
                    ? [...pins, slug]
                    : pins.filter((value) => value !== slug)
                  set(next)
                  try {
                    localStorage.setItem(key, JSON.stringify(next))
                    warn(false)
                  } catch {
                    warn(true)
                  }
                }}
              />
              {label}
            </label>
          ))}
          <small>
            {temporary ? 'Changes last until you leave this page.' : 'Saved on this browser.'}
          </small>
        </div>
      </details>
    </div>
  )
}
