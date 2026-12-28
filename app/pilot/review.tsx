'use client'
import { useState } from 'react'
import { z } from 'zod'
import { worksheets, reasons } from '@/lib/pilot-steps'
const result = z.object({
  title: z.string(),
  device: z.string().optional(),
  simulated: z.boolean(),
  answers: z.array(
    z.object({
      task: z.string().min(1),
      reason: z.union([z.enum(reasons), z.literal('')]).optional(),
      seconds: z.number().int().nonnegative().optional(),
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
const priorities = { Blocked: 0, 'Needed help': 1, Skipped: 2, Passed: 3 }
type Issue = {
  id: string
  sheet: string
  task: string
  reason: string
  outcome: keyof typeof priorities
  state: 'Open' | 'In progress' | 'Retest' | 'Passed retest'
  seconds?: number
}
function reconcile(previous: Issue[], index: number, file: z.infer<typeof result>) {
  const board = new Map(previous.map((row) => [row.id, row]))
  file.answers.forEach((a, i) => {
    const id = [index, file.device || '', i].join('/')
    const prior = board.get(id)
    if (a.result === 'Passed' && !a.reason) {
      if (prior) board.set(id, { ...prior, state: 'Passed retest' })
      return
    }
    board.set(id, {
      id,
      sheet: worksheets[index].name + (file.device ? ' · ' + file.device : ''),
      task: a.task,
      outcome: a.result,
      reason: a.reason || '',
      seconds: a.seconds,
      state: 'Open',
    })
  })
  return [...board.values()].sort(
    (a, b) =>
      Number(a.state === 'Passed retest') - Number(b.state === 'Passed retest') ||
      priorities[a.outcome] - priorities[b.outcome],
  )
}
export function PilotReview() {
  const [answers, set] = useState<Record<number, string>>({})
  const [issues, track] = useState<Issue[]>([])
  const unresolved = issues.filter((issue) => issue.state !== 'Passed retest')
  const [observed, confirm] = useState(false)
  const ready = observed && !unresolved.length && worksheets.every((_, i) => answers[i] === 'Passed')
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
                  const parsed = result.parse(JSON.parse(await file.text()))
                  const outcome = review(parsed, i)
                  if (element.files?.[0] === file) {
                    if (!outcome.startsWith('Use a physical')) {
                      if (i !== 2 && parsed.device) throw Error()
                      track((old) => reconcile(old, i, parsed))
                    }
                    update(outcome)
                  }
                } catch {
                  if (element.files?.[0] === file) update('Check the file and worksheet version.')
                }
              }}
            />
            <small>{answers[i] || 'Awaiting results'}</small>
          </label>
        ))}
        {!!issues.length && (
          <section className="stack">
            <h2>Pilot feedback · {unresolved.length} open</h2>
            <p>
              Blocked tasks come first. Upload a new passing worksheet for the same device type to close
              an issue. Download your list before leaving.
            </p>
            {issues.map((issue) => (
              <article key={issue.id} className="panel stack smallgap">
                <strong>
                  {issue.sheet} · {issue.outcome}
                </strong>
                <p>{issue.task}</p>
                {issue.reason && <p>{issue.reason}</p>}
                {issue.seconds !== undefined && <small>{issue.seconds} seconds</small>}
                {issue.state === 'Passed retest' ? (
                  <b>Passed retest</b>
                ) : (
                  <label>
                    Follow up
                    <select
                      value={issue.state}
                      onChange={(e) => {
                        const value = e.target.value
                        if (value === 'Open' || value === 'In progress' || value === 'Retest')
                          track((old) =>
                            old.map((x) => (x.id === issue.id ? { ...x, state: value } : x)),
                          )
                      }}
                    >
                      <option>Open</option>
                      <option>In progress</option>
                      <option>Retest</option>
                    </select>
                  </label>
                )}
              </article>
            ))}
            <a
              className="link"
              download="pilot-feedback.json"
              href={
                'data:application/json;charset=utf-8,' +
                encodeURIComponent(JSON.stringify(issues, null, 2))
              }
            >
              Download feedback
            </a>
          </section>
        )}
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
