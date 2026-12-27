alter table uc.sessions add column pending boolean not null default false;
create table uc.authenticators (
 user_id uuid primary key,
 sealed text not null,
 counter bigint not null,
 recovery text not null
);
alter table uc.authenticators enable row level security;
grant select, insert, update, delete on uc.authenticators to urban_runtime;
create policy server_only on uc.authenticators for all to urban_runtime using(true) with check(true);
