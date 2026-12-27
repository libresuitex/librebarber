create table uc.incidents (
 day date not null,
 area text not null,
 hits integer not null default 1,
 latest timestamptz not null default now(),
 primary key(day,area)
);
alter table uc.incidents enable row level security;
grant select,insert,update,delete on uc.incidents to urban_runtime;
create policy server_only on uc.incidents for all to urban_runtime using(true) with check(true);
