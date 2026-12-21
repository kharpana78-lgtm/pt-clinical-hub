set role anon;
do $$
begin
  begin
    perform count(*) from public.library_items;
    raise exception 'FAIL: anon can read library_items';
  exception when insufficient_privilege then
    raise notice 'OK: anon denied on library_items';
  end;
  begin
    perform count(*) from public.profiles;
    raise exception 'FAIL: anon can read profiles';
  exception when insufficient_privilege then
    raise notice 'OK: anon denied on profiles';
  end;
end $$;
