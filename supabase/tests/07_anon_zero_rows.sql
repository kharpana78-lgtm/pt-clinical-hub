-- RLS, not just the missing grant: give anon the same SELECT privilege
-- Supabase grants by default, then show RLS still returns zero rows.
grant select on all tables in schema public to anon;

set role anon;

do $$
declare
  r record;
  n bigint;
begin
  for r in select tablename from pg_tables where schemaname = 'public' order by tablename loop
    execute format('select count(*) from public.%I', r.tablename) into n;
    if n <> 0 then
      raise exception 'FAIL: anon sees % rows in %', n, r.tablename;
    end if;
  end loop;
  raise notice 'OK: anon sees zero rows in every public table even with SELECT granted';
end $$;

reset role;
revoke select on all tables in schema public from anon;

-- and the REST endpoint equivalent, which the docs show as a curl:
--   curl "$SUPABASE_URL/rest/v1/library_items?select=*" -H "apikey: $ANON_KEY"
--   -> 401 / empty because no policy targets anon
