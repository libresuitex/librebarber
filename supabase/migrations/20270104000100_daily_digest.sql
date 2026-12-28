create table uc.daily_digest (
 account uuid primary key references uc.staff on delete cascade,
 enabled boolean not null default true,
 last_day date,
 attempted_at timestamptz
);
alter table uc.daily_digest enable row level security;
grant select,insert,update,delete on uc.daily_digest to urban_runtime;
create policy server_only on uc.daily_digest for all to urban_runtime using(true) with check(true);
