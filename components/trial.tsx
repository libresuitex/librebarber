'use client'
import { useWords } from '@/components/words'
import { useState } from 'react'
type Result = 'Passed' | 'Needed help' | 'Blocked' | 'Skipped'
const options: Result[] = ['Passed', 'Needed help', 'Blocked', 'Skipped']
export function Worksheet({
  title,
  steps,
  device = false,
}: {
  title: string
  steps: string[]
  device?: boolean
}) {
  const words = useWords()

  const [answers, set] = useState<{ task: string; result: Result; reason: string; seconds?: number }[]>(
    [],
  )
  const setup = title === 'First day setup'
  const [started, start] = useState<number | null>(null)
  const [elapsed, hold] = useState(0)
  function timeNow() {
    return elapsed + (started === null ? 0 : performance.now() - started)
  }
  function resetTimer() {
    start(null)
    hold(0)
  }
  const [reason, note] = useState('')
  const [kind, select] = useState('')
  const index = answers.length
  const done = index === steps.length
  const retest = answers.flatMap((a, i) => (a.result === 'Passed' ? [] : [i + 1]))
  const simulated = kind === 'Emulated browser'
  return (
    <section className="panel stack">
      <h1>{title}</h1>
      {device && (
        <label>
          {words('Device being tested')}
          <select disabled={index > 0} value={kind} onChange={(e) => select(e.target.value)}>
            <option value="">{words('Choose a device')}</option>
            {['Android phone', 'iPhone', 'Tablet', 'Desktop', 'Emulated browser'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      )}
      <progress className="w-full" aria-label="Tasks reviewed" max={steps.length} value={index} />
      {!done ? (
        <>
          <div aria-live="polite">
            <small>
              {words('Task')} {index + 1} {words('of')} {steps.length}
            </small>
            <h2>{steps[index]}</h2>
          </div>
          {setup && (
            <div className="flex gap-3 flex-wrap items-center">
              <button
                className="link"
                onClick={() => {
                  if (started === null) start(performance.now())
                  else {
                    hold(timeNow())
                    start(null)
                  }
                }}
              >
                {started !== null ? 'Pause timer' : elapsed ? 'Resume timer' : 'Time this task'}
              </button>
              <small role="status">
                {started !== null
                  ? 'Timing this task'
                  : elapsed
                    ? Math.round(elapsed / 1000) + ' s paused'
                    : 'Optional · start when the owner begins'}
              </small>
            </div>
          )}
          <label>
            {words('What got in the way?')}
            <select value={reason} onChange={(e) => note(e.target.value)}>
              <option value="">{words('No issue recorded')}</option>
              {[
                'Could not find the action',
                'Unclear wording',
                'Hard to read or tap',
                'Connection issue',
                'Feature unavailable',
                'Unexpected result',
              ].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <div className="flex gap-3 flex-wrap">
            {options.map((result) => (
              <button
                key={result}
                className="btn small secondary"
                disabled={device && !kind}
                onClick={() => {
                  const seconds = started !== null || elapsed ? Math.round(timeNow() / 1000) : undefined
                  set([...answers, { task: steps[index], result, reason, seconds }])
                  resetTimer()
                  note('')
                }}
              >
                {result}
              </button>
            ))}
          </div>
          {setup && (
            <button
              className="link self-start"
              onClick={() => {
                set([
                  ...answers,
                  ...steps
                    .slice(index)
                    .map((task, i) => ({
                      task,
                      result: 'Skipped' as const,
                      reason: i === 0 ? reason : '',
                      seconds:
                        i === 0 && (started !== null || elapsed)
                          ? Math.round(timeNow() / 1000)
                          : undefined,
                    })),
                ])
                resetTimer()
              }}
            >
              Stop here and mark remaining tasks skipped
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            {answers.filter((a) => a.result === 'Needed help').length} {words('needed help ·')}{' '}
            {answers.filter((a) => a.result === 'Blocked').length} {words('blocked ·')}{' '}
            {answers.filter((a) => a.result === 'Skipped').length} {words('skipped')}
          </p>
          <h2 role="status">
            {answers.filter((a) => a.result === 'Passed').length} {words('of')} {index} {words('passed')}
          </h2>
          {simulated && <p>{words('Browser simulation only. Repeat on a physical device.')}</p>}
          {retest.length > 0 && (
            <p>
              <strong>{words('Try these tasks again')}</strong> · {retest.join(', ')}
            </p>
          )}
          {setup && answers.every((a) => a.seconds !== undefined) && (
            <p>
              Recorded time · {answers.reduce((total, a) => total + (a.seconds ?? 0), 0)} seconds · Goal
              under 30 minutes
            </p>
          )}
          {answers.map((a, i) => (
            <p key={a.task}>
              <b>
                {i + 1}. {words(a.result)}
              </b>{' '}
              · {a.task} {a.seconds !== undefined && ' · ' + a.seconds + ' s'}{' '}
              {a.reason && ' — ' + a.reason}
            </p>
          ))}
          <a
            className="btn"
            download={
              device
                ? 'device-check.json'
                : title === 'First day setup'
                  ? 'first-day-setup.json'
                  : 'shop-pilot.json'
            }
            href={
              'data:application/json;charset=utf-8,' +
              encodeURIComponent(
                JSON.stringify(
                  { title, device: kind || undefined, simulated, retest, answers },
                  null,
                  2,
                ),
              )
            }
          >
            {words('Save results')}
          </a>
          <button
            className="link"
            onClick={() => {
              set([])
              select('')
              note('')
            }}
          >
            {words('Start a new test')}
          </button>
        </>
      )}
      {index > 0 && (
        <button
          className="link"
          onClick={() => {
            resetTimer()
            note(answers[index - 1].reason)
            set(answers.slice(0, -1))
          }}
        >
          {words('Review previous answer')}
        </button>
      )}
      <small>
        {words('Results stay in this tab until you download them. Reloading clears this form.')}
      </small>
    </section>
  )
}
