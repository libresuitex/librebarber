import { openingChecks } from '@/lib/opening-checks'
import type { Dashboard } from '@/lib/model'
export function Opening({ d }: { d: Dashboard }) {
  const checks = openingChecks(d)
  const first = checks[0]
  return (
    <section aria-label="Opening checks" className="stack smallgap">
      {first ? (
        <div className="info">
          <strong>{first.issue}</strong>
          <p>{first.steps}</p>
          <a className="link" href={first.href}>
            {first.action}
          </a>
        </div>
      ) : (
        <p>No opening issues flagged. Confirm the team is here before opening.</p>
      )}
      {checks.length > 1 && (
        <details>
          <summary>Other opening checks · {checks.length - 1}</summary>
          <div className="stack mt-4">
            {checks.slice(1).map((check) => (
              <div key={check.issue}>
                <strong>{check.issue}</strong>
                <p>{check.steps}</p>
                <a className="link" href={check.href}>
                  {check.action}
                </a>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  )
}
