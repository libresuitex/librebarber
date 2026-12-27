import { starters } from '@/lib/starters'
import { useState } from 'react'
import { api, useAction } from '../ui'
import type { StageProps } from './stages'
const limits = [
  ['days', 'Days customers can book ahead', 1, 60],
  ['grid', 'Minutes between offered start times', 5, 60],
  ['lead', 'Minimum notice in minutes', 0, 1440],
  ['cutoff', 'Minutes before a visit when changes close', 0, 1440],
  ['hold', 'Minutes to complete a deposit', 1, 30],
  ['review', 'Minutes to review a deposit', 1, 120],
] as const
export function Policies({ starter, d, next, refresh }: StageProps) {
  const [shop] = useState(d.shop)
  const [apply, setApply] = useState(false)
  const preset = starter ? starters[starter] : undefined
  const a = useAction()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        void a.run(async () => {
          const timing = Object.fromEntries(limits.map(([name]) => [name, Number(data.get(name))]))
          await api('setup-policy', {
            ...timing,
            policy: data.get('policy'),
            cancellation: data.get('cancellation'),
            revision: shop.revision,
          })
          await refresh()
          next()
        })
      }}
    >
      <p>
        These rules apply to new bookings. Existing appointments keep their original cancellation terms.
      </p>
      {preset && (
        <button type="button" className="btn secondary" onClick={() => setApply(!apply)}>
          {apply ? 'Restore saved rules' : 'Use ' + preset.title + ' defaults'} · {preset.days} days
          ahead, {preset.grid} min intervals, {preset.lead} min notice
        </button>
      )}
      <div className="fields">
        {limits.map(([name, label, min, max]) => (
          <label key={name}>
            {label}
            <input
              name={name}
              type="number"
              min={min}
              max={max}
              key={String(apply && ['days', 'grid', 'lead'].includes(name))}
              defaultValue={
                apply && preset && (name === 'days' || name === 'lead' || name === 'grid')
                  ? preset[name]
                  : shop[name]
              }
              required
            />
          </label>
        ))}
      </div>
      <p>
        A change cutoff of 120 minutes lets customers change or cancel until two hours before the visit.
      </p>
      <label>
        Cancellation instructions (optional)
        <textarea
          name="cancellation"
          maxLength={400}
          rows={3}
          defaultValue={shop.profile.cancellation}
        />
      </label>
      <label>
        Deposit and refund policy (required for GCash)
        <textarea name="policy" maxLength={2000} rows={4} defaultValue={shop.policy} />
      </label>
      <p>Explain what happens if a customer cancels, arrives late or misses a visit.</p>
      {a.feedback}
      <button className="btn" disabled={a.busy}>
        Save booking rules
      </button>
    </form>
  )
}
