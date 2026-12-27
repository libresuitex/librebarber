import { api, useLoad, useAction } from './ui'
import { dateLabel } from '@/lib/model'
export function ReturnReminder({ email }: { email: boolean }) {
  const l = useLoad<{ enabled: boolean; date: string | null }>('return-preference')
  const a = useAction()
  if (!l.data) return null
  const { date, enabled } = l.data
  return (
    <section className="panel stack smallgap">
      <h2>Next haircut reminder</h2>
      <p>
        {date
          ? 'Your usual interval suggests ' + dateLabel(date) + '.'
          : 'After three completed visits we can suggest a return date when you have no upcoming bookings.'}
      </p>
      {email && (
        <p>
          Includes one reminder per visit cycle at your verified account email. Turn it off here anytime.
        </p>
      )}
      <button
        className="link self-start"
        disabled={a.busy}
        onClick={() =>
          void a.run(async () => {
            await api('return-preference', { enabled: !enabled })
            await l.refresh()
          })
        }
      >
        {enabled ? 'Turn off haircut reminders' : 'Turn on haircut reminders'}
      </button>
      {a.feedback}
    </section>
  )
}
