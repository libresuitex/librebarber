import { CalendarCheck } from '@phosphor-icons/react/dist/ssr/CalendarCheck'
import { Clock } from '@phosphor-icons/react/dist/ssr/Clock'
import { CheckCircle } from '@phosphor-icons/react/dist/ssr/CheckCircle'
import { Scissors } from '@phosphor-icons/react/dist/ssr/Scissors'
import { clock, type Visit } from '@/lib/model'
export function DayOverview({ visits, now }: { visits: Visit[]; now: number }) {
  const confirmed = visits.filter((v) => v.state === 'confirmed')
  const next = confirmed.find((v) => v.attendance === 'scheduled' && Date.parse(v.starts_at) >= now)
  const metrics = [
    { label: 'Confirmed', value: confirmed.length, Icon: CalendarCheck },
    {
      label: 'In service',
      value: confirmed.filter((v) => v.attendance === 'in-service').length,
      Icon: Scissors,
    },
    {
      label: 'Completed',
      value: confirmed.filter((v) => v.attendance === 'completed').length,
      Icon: CheckCircle,
    },
    { label: 'Next booking', value: next ? clock(next.starts_at) : '—', Icon: Clock },
  ]
  return (
    <dl className="day-overview" aria-label="Selected day">
      {metrics.map(({ label, value, Icon }) => (
        <div key={label}>
          <dt className="body-5">
            <Icon size={22} weight="duotone" aria-hidden />
            {label}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
