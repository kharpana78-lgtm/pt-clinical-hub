set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);
do $$
declare
  v_title text;
  v_cases integer;
begin
  select title into v_title from public.library_items where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  select count(*) into v_cases from public.cases;
  if v_title <> 'Phonophoresis for knee OA' then
    raise exception 'FAIL: user B changed user A item title to %', v_title;
  end if;
  if v_cases <> 1 then
    raise exception 'FAIL: user B deleted user A case';
  end if;

  -- prune_search_history keeps the newest N
  insert into public.search_history (query) select 'query ' || g from generate_series(1, 20) g;
  perform public.prune_search_history('11111111-1111-1111-1111-111111111111', 10);
  if (select count(*) from public.search_history) <> 10 then
    raise exception 'FAIL: prune_search_history left % rows', (select count(*) from public.search_history);
  end if;
  raise notice 'OK: user A data intact; prune_search_history keeps newest 10';
end $$;
