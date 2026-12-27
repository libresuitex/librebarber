import { useWords } from '@/components/words'
import { starters } from '@/lib/starters'
import { Team } from '../owner'
import type { StageProps } from './stages'
import { api, useAction } from '../ui'
export function Staffing({ starter, d, refresh, next }: StageProps) {
  const words = useWords()

  const action = useAction()
  const working = d.team.filter(
    (m) => m.active && m.barber && m.skills.length && d.shifts.some((s) => s.staff === m.id),
  )
  const solo =
    !d.team.some((m) => m.id === d.uid && (m.barber || m.skills.length)) &&
    !d.shifts.some((s) => s.staff === d.uid)
  return (
    <>
      <p>
        {words(
          'Choose who cuts hair, the services they offer and when they work. Each barber needs at least one shift and an available chair.',
        )}
      </p>
      {starter && (
        <section className="panel stack smallgap">
          <b>
            {words(starters[starter].title)} {words('· staffing check')}
          </b>
          <p>{words(starters[starter].team)}</p>
          <p>
            {working.length} {words('scheduled barbers ·')} {d.chairs.filter((c) => c.active).length}{' '}
            {words('active chairs')}
          </p>
          <p>
            {words('Suggested capacity ·')} {starters[starter].capacity}{' '}
            {words('simultaneous cuts. Check chair types and overlapping shifts before opening.')}
          </p>
        </section>
      )}
      {solo && (
        <details className="panel">
          <summary>{words('I cut hair at this shop')}</summary>
          <div className="stack">
            <p>
              {words(
                'Make yourself available for all visible services during your current opening hours. You can adjust individual shifts below.',
              )}
            </p>
            <button
              className="btn"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await api('owner-shifts')
                  await refresh()
                })
              }
            >
              {words('Use my shop hours')}
            </button>
            {action.feedback}
          </div>
        </details>
      )}
      <p role="status">
        {working.length} {words('scheduled barbers ·')} {d.chairs.filter((c) => c.active).length}{' '}
        {words('active chairs')}
      </p>
      <Team d={d} refresh={refresh} guided />
      <button className="btn" onClick={next}>
        {words('Continue to payments')}
      </button>
    </>
  )
}
