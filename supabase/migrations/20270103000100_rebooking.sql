create table uc.return_reminders (
 account uuid primary key references uc.customers on delete cascade,
 opted_in timestamptz default now(),
 last_visit uuid,
 attempted_at timestamptz
);
alter table uc.return_reminders enable row level security;
grant select,insert,update,delete on uc.return_reminders to urban_runtime;
create policy server_only on uc.return_reminders for all to urban_runtime using(true) with check(true);
create index completed_customer_cuts on uc.bookings(customer,starts_at desc) where attendance='completed' and state='confirmed';
