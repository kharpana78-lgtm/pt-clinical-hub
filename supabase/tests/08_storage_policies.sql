-- Private bucket, one folder per user: A can write under <A>/, not under <B>/,
-- and B cannot read A's object even knowing its name.
set role authenticated;

-- as user A
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);

insert into storage.objects (bucket_id, name)
values ('hub-files', '11111111-1111-1111-1111-111111111111/1700000000-knee-oa.pdf');

do $$
begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('hub-files', '22222222-2222-2222-2222-222222222222/sneaky.pdf');
    raise exception 'FAIL: user A wrote into user B folder';
  exception when insufficient_privilege then
    raise notice 'OK: cross-user storage write blocked';
  end;
end $$;

do $$
declare
  n integer;
begin
  select count(*) into n from storage.objects;
  if n <> 1 then
    raise exception 'FAIL: user A should see 1 object, sees %', n;
  end if;
end $$;

-- as user B
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', false);

do $$
declare
  n integer;
begin
  select count(*) into n from storage.objects;
  if n <> 0 then
    raise exception 'FAIL: user B sees % of user A storage objects', n;
  end if;

  begin
    perform 1 from storage.objects
    where name = '11111111-1111-1111-1111-111111111111/1700000000-knee-oa.pdf';
    if found then
      raise exception 'FAIL: user B read user A object by path';
    end if;
  end;
  raise notice 'OK: storage objects are private per user';
end $$;
