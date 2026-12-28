'use client'
import { useState } from 'react'
import { z } from 'zod'
import { worksheets } from '@/lib/pilot-steps'
const result = z.object({
  title: z.string(),
  device: z.string().optional(),
  simulated: z.boolean(),
  answers: z.array(
    z.object({
      task: z.string().min(1),
      result: z.enum(['Passed', 'Skipped', 'Blocked', 'Needed help']),
    }),
  ),
})
export function review(input: unknown, index: number) {
  const file = result.parse(input)
  const sheet = worksheets[index]
  if (
    !sheet ||
    file.title !== sheet.name ||
    file.answers.length !== sheet.steps.length ||
    new Set(file.answers.map((a) => a.task)).size !== sheet.steps.length
  )
    throw Error()
  if (
    file.simulated ||
    (index === 2 && !['Android phone', 'iPhone', 'Tablet'].includes(file.device || ''))
  )
    return 'Use a physical phone or tablet.'
  if (sheet.steps.some((task, i) => file.answers[i].task !== task)) throw Error()
  const retry = file.answers.flatMap((a, i) => (a.result === 'Passed' ? [] : [i + 1]))
  return retry.length ? 'Repeat tasks ' + retry.join(', ') : 'Passed'
}
export function PilotReview() {
  const [answers, set] = useState<Record<number, string>>({})
  const [observed, confirm] = useState(false)
  const ready = observed && worksheets.every((_, i) => answers[i] === 'Passed')
  return (
    <details className="panel stack">
      <summary>Review pilot results</summary>
      <div className="stack">
        <p>
          Choose the three saved results from this version. Files stay in this tab. Use fictional
          records.
        </p>
        {worksheets.map((sheet, i) => (
          <label key={sheet.name}>
            {sheet.name} · JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const element = e.currentTarget,
                  file = element.files?.[0]
                const update = (status: string) => set((old) => ({ ...old, [i]: status }))
                confirm(false)
                update('')
                if (!file) return
                try {
                  if (file.size > 65536) throw Error()
                  const outcome = review(JSON.parse(await file.text()), i)
                  if (element.files?.[0] === file) update(outcome)
                } catch {
                  if (element.files?.[0] === file) update('Check the file and worksheet version.')
                }
              }}
            />
            <small>{answers[i] || 'Awaiting results'}</small>
          </label>
        ))}
        <label className="check">
          <input type="checkbox" checked={observed} onChange={(e) => confirm(e.target.checked)} />I
          observed an independent shop owner complete setup and a shift without coaching.
        </label>
        <p role="status">
          {ready
            ? 'Pilot evidence collected. Review with the owner before any release decision.'
            : 'Pilot pending. Complete missing checks and repeat any flagged tasks.'}
        </p>
      </div>
    </details>
  )
}
