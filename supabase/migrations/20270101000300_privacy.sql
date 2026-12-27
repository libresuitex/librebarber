create table uc.privacy_requests(
 id uuid primary key default gen_random_uuid(),
 requester uuid not null,
 kind text not null check(kind in ('copy','delete')),
 created timestamptz not null default now(),
 reviewed timestamptz,
 reviewer uuid
);
create unique index privacy_outstanding on uc.privacy_requests(requester,kind) where reviewed is null;
alter table uc.privacy_requests enable row level security;
grant select,insert,update on uc.privacy_requests to urban_runtime;
create policy server_only on uc.privacy_requests for all to urban_runtime using(true) with check(true);
