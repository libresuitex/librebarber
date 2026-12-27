import { useWords } from '@/components/words'
import { starters, type Starter } from '@/lib/starters'
import { useState } from 'react'
import { api, useAction } from '../ui'
import type { StageProps } from './stages'
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const time = (n: number) => [Math.floor(n / 60), n % 60].map((v) => String(v).padStart(2, '0')).join(':')
const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3))
export function Week({ d, refresh, next, chooseStarter, starter }: StageProps) {
  const words = useWords()

  const [original] = useState(d.hours)
  const [week, set] = useState(() =>
    original.map((h) => ({ ...h, opens: time(h.opens), closes: time(h.closes) })),
  )
  const action = useAction()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        void action.run(async () => {
          const hours = week.map((h) => ({ ...h, opens: minutes(h.opens), closes: minutes(h.closes) }))
          for (const h of hours)
            if (h.opens >= h.closes) throw Error('Choose a later closing time on ' + days[h.dow] + '.')
          await api('setup-hours', { hours, original })
          await refresh()
          next()
        })
      }}
    >
      <p>
        {words('Set your usual week in')} {d.shop.profile.zone.replaceAll('_', ' ')}{' '}
        {words('time. Uncheck a day to close. Special dates in Settings take priority.')}
      </p>
      <label>
        {words('Start with a schedule')}
        <select
          value={starter ?? ''}
          onChange={(e) => {
            const id = e.target.value as Starter
            chooseStarter(id || undefined)
            const preset = starters[id]
            set(
              original.map((h) =>
                preset
                  ? {
                      dow: h.dow,
                      opens: preset.opens,
                      closes: preset.closes,
                      closed: preset.off.includes(h.dow),
                    }
                  : { ...h, opens: time(h.opens), closes: time(h.closes) },
              ),
            )
          }}
        >
          <option value="">{words('Use saved hours')}</option>
          {Object.entries(starters).map(([id, v]) => (
            <option key={id} value={id}>
              {words(v.title)} · {v.opens} {words('to')} {v.closes}
            </option>
          ))}
        </select>
      </label>
      {starter && (
        <p className="setup-note">
          {words('Review before saving. We’ll suggest')} {starters[starter].grid}{' '}
          {words('minute intervals and')} {starters[starter].lead}{' '}
          {words(
            'minutes’ notice at Booking and cancellation on this device. Staff shifts stay unchanged.',
          )}
        </p>
      )}
      {week.map(({ dow, opens, closes, closed }) => {
        const update = (patch: Partial<(typeof week)[number]>) =>
          set(week.map((h) => (h.dow === dow ? { ...h, ...patch } : h)))
        return (
          <div className="week-day" key={dow}>
            <label className="check">
              <input type="checkbox" checked={!closed} onChange={() => update({ closed: !closed })} />
              {words(days[dow])}
            </label>
            {closed ? (
              <span>{words('Closed')}</span>
            ) : (
              <div className="time-pair">
                <label>
                  {words('Opens')}
                  <input
                    aria-label={words(days[dow]) + ' ' + words('opens')}
                    required
                    type="time"
                    value={opens}
                    onChange={(e) => update({ opens: e.target.value })}
                  />
                </label>
                <label>
                  {words('Closes')}
                  <input
                    aria-label={words(days[dow]) + ' ' + words('closes')}
                    required
                    type="time"
                    value={closes}
                    onChange={(e) => update({ closes: e.target.value })}
                  />
                </label>
              </div>
            )}
            {!closed && (
              <button
                className="link"
                type="button"
                onClick={() => set(week.map((h) => (h.closed ? h : { ...h, opens, closes })))}
              >
                {words('Apply to all open days')}
              </button>
            )}
          </div>
        )
      })}
      {action.feedback}
      <button className="btn" disabled={action.busy}>
        {words('Save weekly hours')}
      </button>
    </form>
  )
}
