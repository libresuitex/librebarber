create table uc.club_settings (
 id integer primary key check(id=1), rules jsonb not null default '{}', revision integer not null default 0
);
insert into uc.club_settings(id) values (1);
create table uc.members (
 customer uuid primary key references uc.customers,
 joined boolean not null default false,
 code uuid unique not null default gen_random_uuid(),
 referred_by uuid references uc.customers,
 birthday text, reminders boolean not null default false,
 check(customer is distinct from referred_by)
);
create table uc.passports (
 booking uuid primary key references uc.bookings,
 customer uuid not null references uc.customers,
 style text not null default '', guard text not null default '', length text not null default '',
 instructions text not null default '', shared boolean not null default false,
 photo text, consented timestamptz, check((photo is null)=(consented is null)),
 revision integer not null default 0
);
create table uc.client_notes (
 customer uuid primary key references uc.customers, actor uuid not null references uc.staff,
 body text not null, revision integer not null default 0
);
create table uc.visit_feedback (
 booking uuid primary key references uc.bookings, customer uuid not null references uc.customers,
 stars int not null check(stars between 1 and 5), body text not null, created timestamptz default clock_timestamp()
);
-- One row per source payment and beneficiary. Corrections invalidate the row through a join.
create table uc.reward_events (
 sale uuid references uc.sales, customer uuid references uc.customers,
 points int not null, stamps int not null, perk text not null, birthday_year integer,
 primary key(sale,customer)
);
create index rewards_by_customer on uc.reward_events(customer);
do $$
declare relation text;
begin
 foreach relation in array array['members','club_settings','passports','client_notes','visit_feedback','reward_events'] loop
  execute format('alter table uc.%I enable row level security',relation);
  execute format('create policy server_only on uc.%I for all to urban_runtime using(true) with check(true)',relation);
  execute format('grant select,insert on uc.%I to urban_runtime',relation);
 end loop;
end $$;
grant update on uc.members,uc.club_settings,uc.passports,uc.client_notes to urban_runtime;
grant delete on uc.passports,uc.visit_feedback to urban_runtime;
