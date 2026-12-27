import { ShiftPanel } from './shift-tools'
import { dateLabel, clock, type Dashboard } from '@/lib/model'
import { api, useAction } from './ui'
export function Handover({ d, refresh }: { d: Dashboard; refresh: () => Promise<void> }) {
  const action = useAction()
  if (!d.notes) return null
  const save = (body: object, form?: HTMLFormElement) =>
    void action.run(async () => {
      await api('handover', body)
      form?.reset()
      await refresh()
    })
  return (
    <ShiftPanel title="Shift handover" status={<>{d.notes.length > 20 ? '20+' : d.notes.length} open</>}>
      <div className="stack">
        {d.notes.slice(0, 20).map((n) => (
          <div key={n.id} className="stack smallgap">
            <small>
              {n.action} · {n.name} · {dateLabel(n.at, true)} {clock(n.at)}
            </small>
            <p className="break-words">{n.detail}</p>
            <button
              className="link"
              disabled={action.busy}
              onClick={() => save({ command: 'resolve', id: n.id })}
            >
              {n.action === 'Shift note' ? 'Acknowledge' : 'Mark task done'}
            </button>
          </div>
        ))}
        {d.notes.length > 20 && <small>Close earlier items to see more.</small>}
        <form
          className="stack smallgap"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            save({ command: data.get('kind'), text: data.get('text') }, e.currentTarget)
          }}
        >
          <label>
            For the next shift
            <select name="kind" disabled={action.busy}>
              <option value="note">Note</option>
              <option value="task">Task</option>
            </select>
          </label>
          <label>
            Message
            <input name="text" required maxLength={240} disabled={action.busy} />
          </label>
          <small>
            Owners and shift leads can read this. Saved in the audit log. Leave out customer details.
          </small>
          <button className="btn small" disabled={action.busy}>
            Add to handover
          </button>
        </form>
        {action.feedback}
      </div>
    </ShiftPanel>
  )
}
