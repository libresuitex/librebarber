'use client'
import { useState } from 'react'
const goals = [
  {
    task: 'First booking',
    hint: 'From opening the booking page to seeing a saved request or hold.',
    limit: 60,
  },
  { task: 'Walk-in', hint: 'From opening the calendar to seeing the new guest on it.', limit: 20 },
  { task: 'Checkout', hint: 'From opening a completed visit to seeing the receipt.', limit: 30 },
]
const outcomes = ['Finished alone', 'With help', 'Could not finish'] as const
type Trial = { goal: (typeof goals)[number]; seconds: number; result: (typeof outcomes)[number] }
export function Timing() {
  const [index, choose] = useState(0)
  const [start, time] = useState<number | null>(null)
  const [trials, set] = useState<Trial[]>([])
  const goal = goals[index]
  const alone = trials.filter((t) => t.result === outcomes[0]).length
  return (
    <details className="panel">
      <summary>Time a first visit</summary>
      <div className="stack mt-4">
        <p>
          Observe on a separate device. Use a test shop and fictional details. Start the timer when the
          person begins.
        </p>
        <label>
          Task to observe
          <select
            disabled={start !== null}
            value={index}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {goals.map((g, i) => (
              <option key={g.task} value={i}>
                {g.task}
              </option>
            ))}
          </select>
        </label>
        <p>
          {goal.hint} Aim for under {goal.limit} seconds.
        </p>
        {start === null ? (
          <button className="btn self-start" onClick={() => time(performance.now())}>
            Start timer
          </button>
        ) : (
          <>
            <p role="status">Timing · Choose the outcome to stop.</p>
            <div className="flex flex-wrap gap-3">
              {outcomes.map((result) => (
                <button
                  key={result}
                  className="btn secondary"
                  onClick={() => {
                    const seconds = Math.ceil(performance.now() - start) / 1000
                    set([{ goal, seconds, result }, ...trials])
                    time(null)
                  }}
                >
                  {result}
                </button>
              ))}
              <button className="link" onClick={() => time(null)}>
                Discard attempt
              </button>
            </div>
          </>
        )}
        {!!trials.length && (
          <>
            <strong role="status">
              {alone} of {trials.length} finished independently ·{' '}
              {Math.floor((alone * 100) / trials.length)}% · Goal 90%
            </strong>
            {trials.map((trial, i) => (
              <p key={trials.length - i}>
                {trial.goal.task} · {trial.result} · {trial.seconds} s ·{' '}
                {trial.result === outcomes[0] && trial.seconds < trial.goal.limit
                  ? 'Within target'
                  : 'Review'}
              </p>
            ))}
            <a
              className="link"
              download="visit-times.json"
              href={
                'data:application/json;charset=utf-8,' +
                encodeURIComponent(JSON.stringify(trials, null, 2))
              }
            >
              Download anonymous timings
            </a>
            <button className="link self-start" disabled={start !== null} onClick={() => set([])}>
              Clear timings
            </button>
          </>
        )}
        <small>Timings stay in this tab until you download them. Reloading clears them.</small>
      </div>
    </details>
  )
}
