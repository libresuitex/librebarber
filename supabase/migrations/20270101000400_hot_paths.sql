create index if not exists expiry_sessions on uc.sessions(expires);
create index if not exists expiry_limits on uc.limits(expires);
create index if not exists recent_completed on uc.bookings(completed_at)
  where state='confirmed' and attendance='completed';
create index if not exists visits_by_start on uc.bookings(starts_at);
