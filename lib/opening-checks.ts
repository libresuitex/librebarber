import type { Dashboard } from './model'
export function openingChecks(d: Dashboard) {
  const b = d.briefing
  if (!b || d.role !== 'owner') return []
  const checks: { issue: string; action: string; href: string; steps: string }[] = []
  function add(issue: string, action: string, href: string, steps: string) {
    checks.push({ issue, action, href, steps })
  }
  if (d.paused || d.shop.online_paused || !d.shop.reservations)
    add(
      'Online reservations paused',
      'Review booking status',
      d.paused || d.shop.online_paused ? '#booking-controls' : '/staff/settings',
      'Check whether the pause was intentional. Verify hours and staffing before reopening.',
    )
  if (!b.roster.length)
    add(
      'No barber on duty today',
      'Review shifts',
      '/staff/team',
      'Check opening hours, leave and assigned shifts. Keep closed days as scheduled.',
    )
  if (!d.chairs.some((c) => c.active))
    add(
      'No active chairs',
      'Review chairs',
      '/staff/team',
      'Confirm that a chair is available in the shop before enabling it.',
    )
  if (d.notices?.cases)
    add(
      'Unresolved payments',
      'Review payment cases',
      '/staff/requests',
      'Match the transfer to the booking reference before recording a decision.',
    )
  if (d.notices?.reviews || d.notices?.requests)
    add(
      'Bookings need a decision',
      'Open requests',
      '/staff/requests',
      'Check deposit proof first. Then confirm or decline pending requests.',
    )
  if (b.low)
    add(
      'Stock running low',
      'Check supplies',
      '/staff/inventory',
      'Count remaining units and check pending supplier orders before ordering more.',
    )
  return checks
}
