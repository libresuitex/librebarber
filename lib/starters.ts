// Drafts only. Existing staff schedules and bookings must never change implicitly.
export const starters = {
  solo: {
    title: 'Solo barber',
    opens: '09:00',
    closes: '17:00',
    off: [0, 1],
    grid: 30,
    lead: 60,
    days: 14,
    team: 'Open “I cut hair at this shop” to copy the saved hours to your schedule, or review your existing shifts.',
  },
  small: {
    title: 'Small team',
    opens: '09:00',
    closes: '19:00',
    off: [0],
    grid: 15,
    lead: 30,
    days: 21,
    team: 'Assign an opening and a closing barber. Check that both cover the busiest hours.',
  },
  large: {
    title: 'Extended team',
    opens: '08:00',
    closes: '21:00',
    off: [] as number[],
    grid: 10,
    lead: 20,
    days: 30,
    team: 'Set staggered shifts and breaks. Match each visible service to a barber and an active chair.',
  },
}
export type Starter = keyof typeof starters
