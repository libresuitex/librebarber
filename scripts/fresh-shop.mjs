import { migrations } from './migrations.mjs'

// Run all changes in a single transaction. Return the password in the last result grid.
export function freshShop() {
  const entries = migrations()
  if (
    !entries.length ||
    entries.some((f) => !/^\d+_[a-z0-9_]+\.sql$/.test(f.name) || /\$(install|migration)\$/.test(f.body))
  )
    throw Error('Invalid migration list')
  const changes = entries
    .map(
      (f) => `execute $migration$
${f.body}
$migration$;
insert into librebarber_ops.migrations(name,checksum) values('${f.name}','${f.checksum}');`,
    )
    .join('\n')
  return `-- LibreBarber. Run the entire script once in an empty Supabase project.
create or replace function pg_temp.prepare_shop() returns table(app_password text)
language plpgsql set search_path=pg_catalog as $install$
begin
 perform pg_advisory_xact_lock(721442);
 if to_regnamespace('uc') is not null or to_regnamespace('librebarber_ops') is not null
 or exists(select from pg_roles where rolname='urban_runtime')
 then raise exception 'Existing installation detected. Nothing was changed.'; end if;
 if exists(select from auth.users) or exists(select from storage.buckets where id='merchant-private')
 then raise exception 'Choose a new, unused project.'; end if;
 create schema librebarber_ops;
 create table librebarber_ops.migrations(name text primary key,checksum text not null,applied_at timestamptz default now());
 alter table librebarber_ops.migrations enable row level security;
${changes}
 app_password := encode(extensions.gen_random_bytes(32),'hex');
 execute format('alter role urban_runtime login password %L',app_password);
 return next;
end $install$;
select * from pg_temp.prepare_shop();
`
}
