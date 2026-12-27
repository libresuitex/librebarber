alter table uc.sessions
  add column handle uuid not null default gen_random_uuid() unique,
  add column device text not null default 'Browser',
  add column created timestamptz not null default now();
create index sessions_by_account on uc.sessions(user_id,expires);
