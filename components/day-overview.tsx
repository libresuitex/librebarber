import { useWords } from '@/components/words'
import { CalendarCheck } from '@phosphor-icons/react/dist/ssr/CalendarCheck'
import { Clock } from '@phosphor-icons/react/dist/ssr/Clock'
import { CheckCircle } from '@phosphor-icons/react/dist/ssr/CheckCircle'
import { Scissors } from '@phosphor-icons/react/dist/ssr/Scissors'
import { clock, type Visit } from '@/lib/model'
import { useState } from 'react'
import { Dialog } from './ui'
const order = ['confirmed', 'serving', 'completed', 'next']
type Layout = { order: string[]; hidden: string[] }
function preferences(key: string): Layout {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null')
    if (
      Array.isArray(data?.order) &&
      data.order.length === order.length &&
      order.every((id) => data.order.includes(id)) &&
      Array.isArray(data.hidden)
    ) {
      return { order: data.order, hidden: order.filter((id) => data.hidden.includes(id)) }
    }
  } catch {}
  return { order, hidden: [] }
}
export function DayOverview({ visits, now, owner }: { visits: Visit[]; now: number; owner?: string }) {
  const words = useWords()

  const key = 'librebarber:overview:' + owner
  const [layout, set] = useState<Layout>(() => (owner ? preferences(key) : { order, hidden: [] }))
  const [edit, show] = useState(false)
  const [warning, warn] = useState(false)
  function update(next: Layout) {
    set(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      warn(false)
    } catch {
      warn(true)
    }
  }
  function move(index: number, delta: number) {
    const items = layout.order.slice()
    const [item] = items.splice(index, 1)
    items.splice(index + delta, 0, item)
    update({ ...layout, order: items })
  }
  const confirmed = visits.filter((v) => v.state === 'confirmed')
  const next = confirmed.find((v) => v.attendance === 'scheduled' && Date.parse(v.starts_at) >= now)
  const metrics = [
    { label: 'Confirmed', value: confirmed.length, Icon: CalendarCheck },
    {
      label: 'In service',
      value: confirmed.filter((v) => v.attendance === 'in-service').length,
      Icon: Scissors,
    },
    {
      label: 'Completed',
      value: confirmed.filter((v) => v.attendance === 'completed').length,
      Icon: CheckCircle,
    },
    { label: 'Next booking', value: next ? clock(next.starts_at) : '—', Icon: Clock },
  ]
  const items = layout.order.map((id) => ({ ...metrics[order.indexOf(id)], id }))
  return (
    <>
      {owner && (
        <button className="link self-end" onClick={() => show(true)}>
          {words('Customize overview')}
        </button>
      )}
      {edit && (
        <Dialog title={words('Customize overview')} close={() => show(false)}>
          <div className="stack smallgap">
            <p>{words('Choose and arrange the daily totals on this device.')}</p>
            {items.map(({ label, id }, i) => (
              <div key={id} className="row">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!layout.hidden.includes(id)}
                    onChange={(e) =>
                      update({
                        ...layout,
                        hidden: e.target.checked
                          ? layout.hidden.filter((item) => item !== id)
                          : [...layout.hidden, id],
                      })
                    }
                  />
                  {words(label)}
                </label>
                <div className="flex">
                  <button
                    className="icon"
                    aria-label={'Move ' + label + ' up'}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    className="icon"
                    aria-label={'Move ' + label + ' down'}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    ↓
                  </button>
                </div>
              </div>
            ))}
            {warning && (
              <p role="alert">
                {words('Browser storage is unavailable. This layout lasts until reload.')}
              </p>
            )}
            <div className="row">
              <button className="link" onClick={() => update({ order, hidden: [] })}>
                {words('Restore defaults')}
              </button>
              <button className="btn" onClick={() => show(false)}>
                {words('Done')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {layout.hidden.length < order.length && (
        <dl className="day-overview" aria-label="Selected day">
          {items
            .filter((item) => !layout.hidden.includes(item.id))
            .map(({ label, value, Icon }) => (
              <div key={label}>
                <dt className="body-5">
                  <Icon size={22} weight="duotone" aria-hidden />
                  {words(label)}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
      )}
    </>
  )
}
