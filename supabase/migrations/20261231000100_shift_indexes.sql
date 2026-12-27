-- Keep historical sales and closed visits out of the active scheduling indexes.
create index if not exists booking_deadlines on uc.bookings(hold_until)
  where state='hold';
create index if not exists pending_visits on uc.bookings(starts_at)
  where state in ('review','request');
create index if not exists reserved_until on uc.bookings(blocked_until)
  where state in ('hold','review','confirmed');
create index if not exists shift_activity on uc.audit(action text_pattern_ops,id desc);
