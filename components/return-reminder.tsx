import { useWords } from '@/components/words'
import { api, useLoad, useAction } from './ui'
import { dateLabel } from '@/lib/model'
export function ReturnReminder({ email, demo }: { email: boolean; demo: boolean }) {
  const words = useWords()

  const l = useLoad<{ enabled: boolean; date: string | null }>('return-preference')
  const a = useAction()
  if (!l.data) return null
  const { date, enabled } = l.data
  return (
    <section className="panel stack smallgap">
      <h2>{words('Next haircut reminder')}</h2>
      <p>
        {date
          ? words('Your usual interval suggests ') + dateLabel(date) + '.'
          : words(
              'After three completed visits we can suggest a return date when you have no upcoming bookings.',
            )}
      </p>
      {demo || !email ? (
        <p>
          {words(
            demo
              ? 'Demo only. No email will be sent.'
              : 'Email delivery is off. You can still see a suggested return date here.',
          )}
        </p>
      ) : (
        <p>
          {words(
            'Includes one reminder per visit cycle at your verified account email. Turn it off here anytime.',
          )}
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
        {enabled ? words('Turn off haircut reminders') : words('Turn on haircut reminders')}
      </button>
      {a.feedback}
    </section>
  )
}
