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

  const [answers, set] = useState<{ task: string; result: Result; reason: string }[]>([])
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
                  set([...answers, { task: steps[index], result, reason }])
                  note('')
                }}
              >
                {result}
              </button>
            ))}
          </div>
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
          {answers.map((a, i) => (
            <p key={a.task}>
              <b>
                {i + 1}. {words(a.result)}
              </b>{' '}
              · {a.task} {a.reason && ' — ' + a.reason}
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
