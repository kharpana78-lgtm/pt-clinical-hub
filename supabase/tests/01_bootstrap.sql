insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'medo@example.com', '{"full_name":"Medo Bedo"}'),
  ('22222222-2222-2222-2222-222222222222', 'other@example.com', '{}');

do $$
declare
  v_regions integer;
  v_profile text;
begin
  select count(*) into v_regions from public.regions where owner_id = '11111111-1111-1111-1111-111111111111';
  if v_regions <> 12 then
    raise exception 'expected 12 seeded regions for user A, got %', v_regions;
  end if;

  select display_name into v_profile from public.profiles where id = '11111111-1111-1111-1111-111111111111';
  if v_profile is distinct from 'Medo Bedo' then
    raise exception 'profile display_name not taken from raw_user_meta_data (got %)', v_profile;
  end if;

  select display_name into v_profile from public.profiles where id = '22222222-2222-2222-2222-222222222222';
  if v_profile is distinct from 'other' then
    raise exception 'profile display_name fallback to email local-part failed (got %)', v_profile;
  end if;

  raise notice 'OK: trigger created profiles and seeded 12 regions per user';
end $$;
