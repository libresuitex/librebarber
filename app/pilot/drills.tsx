'use client'
import { useState } from 'react'
const drills = [
  {
    title: 'Front desk',
    question: 'A guest shows a payment screenshot. The shop wallet has no matching transfer.',
    options: ['Mark paid', 'Keep the payment pending'],
    correct: 1,
    why: 'Verify the amount and reference in the shop wallet before giving credit.',
  },
  {
    title: 'Barber',
    question: 'Your next guest has arrived. Your chair is still occupied.',
    options: ['Check the guest in and keep them waiting', 'Start the next service'],
    correct: 0,
    why: 'Check in records arrival. Start service only when the chair and barber are free.',
  },
  {
    title: 'Cashier',
    question: 'The connection dropped just after you saved a sale.',
    options: ['Charge again', 'Look up the receipt first'],
    correct: 1,
    why: 'The payment may already be recorded. Reconnect and check the sale before trying again.',
  },
  {
    title: 'Owner',
    question: 'The register expects 850. You counted 800 twice.',
    options: ['Record 800 and investigate the difference', 'Enter 850 to balance'],
    correct: 0,
    why: 'Keep the actual count. Check the shift for a missed sale, refund or withdrawal.',
  },
]
export function Drills() {
  const [index, set] = useState(0)
  const [choice, pick] = useState<number>()
  const task = drills[index]
  return (
    <details className="panel">
      <summary>Practice difficult situations</summary>
      <div className="stack mt-4">
        <small>Training only · No changes to shop records</small>
        {task ? (
          <>
            <strong>
              {task.title} · {index + 1} of {drills.length}
            </strong>
            <p>{task.question}</p>
            {task.options.map((option, i) => (
              <button
                className="btn secondary"
                key={option}
                onClick={() => pick(i)}
                disabled={choice === task.correct}
              >
                {option}
              </button>
            ))}
            {choice !== undefined && (
              <p role="status" className="info">
                <b>{choice === task.correct ? 'Correct. ' : 'Try again. '}</b>
                {task.why}
              </p>
            )}
            {choice === task.correct && (
              <button
                className="btn"
                onClick={() => {
                  pick(undefined)
                  set(index + 1)
                }}
              >
                {index === drills.length - 1 ? 'Finish practice' : 'Next situation'}
              </button>
            )}
          </>
        ) : (
          <>
            <p role="status">All four situations completed.</p>
            <button className="link" onClick={() => set(0)}>
              Practice again
            </button>
          </>
        )}
      </div>
    </details>
  )
}
