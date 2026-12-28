import { type Visit, clock, stateName } from '@/lib/model'
import { useWords } from './words'
import { useAction, api } from './ui'
import { CheckoutLink } from './shop-floor'

export function DeskQueue({
  rows,
  day,
  open,
  refresh,
}: {
  rows: Visit[]
  day: string
  open: (id: string) => void
  refresh: () => Promise<void>
}) {
  const words = useWords()
  const action = useAction()
  const confirmed = rows.filter((v) => v.state === 'confirmed')
  return (
    <div className="stack">
      {action.feedback}
      {!confirmed.length && <p>{words('No confirmed visits today.')}</p>}
      {confirmed.map((v) => (
        <div key={v.id} className="row flex-wrap gap-2">
          <button className="floor-visit text-left" onClick={() => open(v.id)}>
            <b>
              {clock(v.starts_at)} · {v.name}
            </b>
            <span>
              {v.assigned} · {v.title} · {words(stateName(v))}
            </span>
          </button>
          {v.attendance === 'scheduled' && (
            <button
              className="btn small secondary"
              disabled={action.busy}
              aria-label={words('Check in') + ' ' + v.name}
              onClick={() =>
                void action.run(async () => {
                  await api('attendance', { id: v.id, status: 'checked-in' })
                  await refresh()
                })
              }
            >
              {words('Check in')}
            </button>
          )}
          {v.attendance === 'completed' && <CheckoutLink day={day} id={v.id} />}
        </div>
      ))}
    </div>
  )
}
