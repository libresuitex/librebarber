-- Existing register items remain untracked until an owner opts in.
alter table uc.products
 drop constraint products_price_check,
 add column supply boolean not null default false,
 add column tracked boolean not null default false,
 add column unit text not null default 'pcs' check(unit in ('pcs','ml','g')),
 add column quantity integer not null default 0 check(quantity>=0),
 add column worth bigint not null default 0 check(worth between 0 and 9007199254740991),
 add column threshold integer not null default 0 check(threshold>=0),
 add column revision integer not null default 0,
 add column category text not null default '',
 add column description text not null default '',
 add column barcode text,
 add column photo text not null default '',
 add constraint product_type check((supply and price=0 and tracked) or (not supply and price>0 and unit='pcs')),
 add constraint tracked_stock check(tracked or (quantity=0 and worth=0));
create unique index distinct_barcode on uc.products(barcode) where active;
grant update(name,price,tracked,quantity,worth,revision,category,description,threshold,barcode,photo) on uc.products to urban_runtime;

create table uc.suppliers (
 id uuid primary key default gen_random_uuid(), name text not null, contact text not null,
 notes text not null, revision integer not null default 0
);
create unique index supplier_name on uc.suppliers(lower(name));
create table uc.purchase_orders (
 id uuid primary key, supplier uuid not null references uc.suppliers,
 lines jsonb not null, created timestamptz not null default clock_timestamp(),
 actor uuid not null references uc.staff, status text not null default 'ordered' check(status in ('ordered','received','cancelled')),
 resolved timestamptz, resolved_by uuid references uc.staff
);
create table uc.recipes (
 service text references uc.services, product uuid references uc.products, amount integer not null check(amount>0),
 primary key(service,product)
);
create table uc.stock_moves (
 id uuid primary key default gen_random_uuid(), product uuid not null references uc.products,
 actor uuid not null references uc.staff, created timestamptz not null default clock_timestamp(),
 kind text not null, delta integer not null check(delta<>0), balance integer not null check(balance>=0),
 cost bigint not null, revenue bigint not null default 0, note text not null default '',
 sale uuid references uc.sales, booking uuid references uc.bookings, purchase uuid references uc.purchase_orders
);
create index stock_date on uc.stock_moves(created desc,id);
create index product_history on uc.stock_moves(product,created desc);
create unique index sale_stock_once on uc.stock_moves(sale,product,kind) where sale is not null;
create unique index visit_stock_once on uc.stock_moves(booking,product) where booking is not null;
create unique index order_stock_once on uc.stock_moves(purchase,product) where purchase is not null;
do $$
declare relation text;
begin
 foreach relation in array array['suppliers','purchase_orders','recipes','stock_moves'] loop
  execute format('alter table uc.%I enable row level security',relation);
  execute format('create policy server_only on uc.%I for all to urban_runtime using(true) with check(true)',relation);
  execute format('grant select,insert on uc.%I to urban_runtime',relation);
 end loop;
end $$;
grant update on uc.suppliers to urban_runtime;
grant update(status,resolved,resolved_by) on uc.purchase_orders to urban_runtime;
grant update(amount),delete on uc.recipes to urban_runtime;
