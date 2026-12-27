-- Keep original receipts intact. Corrections are independent ledger events.
create table uc.register_shifts (
 id uuid primary key default gen_random_uuid(), cashier uuid not null references uc.staff,
 opened timestamptz not null default clock_timestamp(), opening integer not null check(opening>=0),
 closed timestamptz, counted bigint check(counted>=0), expected bigint,
 check ((closed is null and counted is null and expected is null) or
 (closed is not null and counted is not null and expected is not null))
);
create unique index one_open_drawer on uc.register_shifts(cashier) where closed is null;
create table uc.sales (
 id uuid primary key, cashier uuid not null references uc.staff, booking uuid references uc.bookings,
 drawer uuid references uc.register_shifts, created timestamptz not null default clock_timestamp(),
 receipt jsonb not null, fingerprint text not null
);
create index sales_by_time on uc.sales(created);
create index sales_by_drawer on uc.sales(drawer);
create table uc.settlements (
 booking uuid primary key references uc.bookings, sale uuid unique not null references uc.sales
);
create table uc.sale_corrections (
 sale uuid primary key references uc.sales, actor uuid not null references uc.staff,
 drawer uuid references uc.register_shifts, created timestamptz not null default clock_timestamp(),
 kind text not null check(kind in ('refund','void')), reason text not null check(length(trim(reason)) between 1 and 200)
);
create index corrections_by_time on uc.sale_corrections(created);
create table uc.products (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 80),
 price integer not null check(price>0), active boolean not null default true
);
create unique index active_product on uc.products(lower(name)) where active;
do $$
declare relation text;
begin
 foreach relation in array array['register_shifts','sales','settlements','sale_corrections','products'] loop
  execute format('alter table uc.%I enable row level security',relation);
  execute format('create policy server_only on uc.%I for all to urban_runtime using(true) with check(true)',relation);
  execute format('grant select,insert on uc.%I to urban_runtime',relation);
 end loop;
end $$;
grant update(active) on uc.products to urban_runtime;
grant update(closed,counted,expected) on uc.register_shifts to urban_runtime;
grant delete on uc.settlements to urban_runtime;
