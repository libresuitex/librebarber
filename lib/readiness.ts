import type { operations } from './operations'
import type { installation } from './installation'
type Health = Pick<
  Awaited<ReturnType<typeof operations>>,
  'warning' | 'failed' | 'summary' | 'email'
> & { incidents: { length: number } }
export function readiness(health: Health, setup?: Awaited<ReturnType<typeof installation>>) {
  const checks = [
    {
      name: 'Hosted installation',
      issue: !setup
        ? 'Run installation checks.'
        : setup.demo
          ? 'A demo cannot verify hosted settings.'
          : setup.issues.length
            ? 'Resolve the installation issues below.'
            : '',
    },
    { name: 'Backup history', issue: health.warning },
    {
      name: 'Visit reminders',
      issue: health.failed ? 'Review failed reminders and retry after checking delivery.' : '',
    },
    {
      name: 'Daily summary',
      issue: health.summary && !health.email ? 'Configure the sender or turn off the summary.' : '',
    },
    {
      name: 'Recent incidents',
      issue: health.incidents.length ? 'Review the last seven days of incidents before rollout.' : '',
    },
  ]
  return { checks, remaining: checks.filter((c) => c.issue).length }
}
