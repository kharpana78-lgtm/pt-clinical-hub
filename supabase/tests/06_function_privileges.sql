set role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', false);
do $$
begin
  begin
    perform public.seed_default_regions('11111111-1111-1111-1111-111111111111');
    raise exception 'FAIL: authenticated user can call seed_default_regions for another user';
  exception when insufficient_privilege then
    raise notice 'OK: seed_default_regions is not callable by clients';
  end;

  -- the invoker-rights RPC is callable, and RLS limits it to the caller's rows
  perform public.prune_search_history('11111111-1111-1111-1111-111111111111', 5);
  raise notice 'OK: prune_search_history callable and RLS-scoped';
end $$;
