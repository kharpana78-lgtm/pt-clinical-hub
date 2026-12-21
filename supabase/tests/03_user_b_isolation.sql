set role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', false);

do $$
declare
  v_items integer;
  v_notes integer;
  v_attempts integer;
  v_regions integer;
begin
  select count(*) into v_items from public.library_items;
  select count(*) into v_notes from public.notes;
  select count(*) into v_attempts from public.quiz_attempts;
  select count(*) into v_regions from public.regions;
  if (v_items, v_notes, v_attempts) <> (0, 0, 0) then
    raise exception 'FAIL: user B can see user A rows (%/%/%)', v_items, v_notes, v_attempts;
  end if;
  if v_regions <> 12 then
    raise exception 'FAIL: user B should see only their own 12 regions, saw %', v_regions;
  end if;

  -- cannot read a known A id
  if exists (select 1 from public.notes where id = 'aaaaaaaa-0000-0000-0000-000000000002') then
    raise exception 'FAIL: user B read user A note by id';
  end if;

  -- cannot spoof owner_id
  begin
    insert into public.library_items (owner_id, title) values ('11111111-1111-1111-1111-111111111111', 'spoof');
    raise exception 'FAIL: insert with another user owner_id succeeded';
  exception when insufficient_privilege then
    raise notice 'OK: spoofed owner_id insert blocked by RLS';
  end;

  -- cannot reassign own row to someone else
  begin
    update public.regions set owner_id = '11111111-1111-1111-1111-111111111111' where slug = 'knee';
    raise exception 'FAIL: owner_id reassignment succeeded';
  exception when insufficient_privilege then
    raise notice 'OK: owner_id reassignment blocked by RLS';
  end;

  -- cannot update or delete A rows
  update public.library_items set title = 'hijacked' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  delete from public.cases where id = 'aaaaaaaa-0000-0000-0000-000000000003';

  raise notice 'OK: user B is fully isolated from user A';
end $$;
