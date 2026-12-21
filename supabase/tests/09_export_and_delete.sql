-- export_my_data returns the caller's rows only; delete_my_account removes the
-- account, its rows and its files, and touches nobody else.

-- anon may not call either function
set role anon;
do $$
begin
  begin
    perform public.export_my_data();
    raise exception 'FAIL: anon called export_my_data';
  exception when insufficient_privilege then
    raise notice 'OK: export_my_data is not callable by anon';
  end;
  begin
    perform public.delete_my_account();
    raise exception 'FAIL: anon called delete_my_account';
  exception when insufficient_privilege then
    raise notice 'OK: delete_my_account is not callable by anon';
  end;
end $$;

-- as user A
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);

do $$
declare
  doc jsonb;
begin
  doc := public.export_my_data();

  if doc ->> 'user_id' <> '11111111-1111-1111-1111-111111111111' then
    raise exception 'FAIL: export belongs to %', doc ->> 'user_id';
  end if;
  if jsonb_array_length(doc -> 'library_items') <> 1 then
    raise exception 'FAIL: export has % library items', jsonb_array_length(doc -> 'library_items');
  end if;
  if jsonb_array_length(doc -> 'notes') <> 1 then
    raise exception 'FAIL: export has % notes', jsonb_array_length(doc -> 'notes');
  end if;
  if jsonb_array_length(doc -> 'regions') <> 12 then
    raise exception 'FAIL: export has % regions', jsonb_array_length(doc -> 'regions');
  end if;
  if jsonb_array_length(doc -> 'cases') <> 1 then
    raise exception 'FAIL: export has % cases', jsonb_array_length(doc -> 'cases');
  end if;
  if doc -> 'profile' ->> 'display_name' <> 'Medo Bedo' then
    raise exception 'FAIL: profile missing from export';
  end if;
  raise notice 'OK: export_my_data returns the full hub for the caller';
end $$;

-- user B's export is empty of A's data
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', false);
do $$
declare
  doc jsonb;
begin
  doc := public.export_my_data();
  if jsonb_array_length(doc -> 'library_items') <> 0 or jsonb_array_length(doc -> 'notes') <> 0 then
    raise exception 'FAIL: user B export contains rows that are not theirs';
  end if;
  raise notice 'OK: export is scoped to the caller';
end $$;

-- user A deletes their account
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);
select public.delete_my_account();

-- verify as the database owner
reset role;
do $$
declare
  n integer;
begin
  select count(*) into n from auth.users where id = '11111111-1111-1111-1111-111111111111';
  if n <> 0 then raise exception 'FAIL: auth user still exists'; end if;

  select count(*) into n from public.profiles where id = '11111111-1111-1111-1111-111111111111';
  if n <> 0 then raise exception 'FAIL: profile still exists'; end if;

  select count(*) into n from public.library_items where owner_id = '11111111-1111-1111-1111-111111111111';
  if n <> 0 then raise exception 'FAIL: library items still exist'; end if;

  select count(*) into n from public.regions where owner_id = '11111111-1111-1111-1111-111111111111';
  if n <> 0 then raise exception 'FAIL: regions still exist'; end if;

  select count(*) into n from public.case_attempts where owner_id = '11111111-1111-1111-1111-111111111111';
  if n <> 0 then raise exception 'FAIL: case attempts still exist'; end if;

  select count(*) into n from storage.objects
   where (storage.foldername(name))[1] = '11111111-1111-1111-1111-111111111111';
  if n <> 0 then raise exception 'FAIL: storage objects still exist'; end if;

  -- the other user is untouched
  select count(*) into n from public.regions where owner_id = '22222222-2222-2222-2222-222222222222';
  if n <> 12 then raise exception 'FAIL: user B lost regions (%)', n; end if;

  select count(*) into n from auth.users where id = '22222222-2222-2222-2222-222222222222';
  if n <> 1 then raise exception 'FAIL: user B auth row gone'; end if;

  raise notice 'OK: delete_my_account removed the account, its rows and its files; other users untouched';
end $$;
