set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);

insert into public.library_items (id, region_id, folder, title, source, url, type, tags, external_id)
select 'aaaaaaaa-0000-0000-0000-000000000001', r.id, 'Knee OA', 'Phonophoresis for knee OA', 'pubmed',
       'https://pubmed.ncbi.nlm.nih.gov/12345678/', 'research', array['knee','oa'], 'PMID:12345678'
from public.regions r where r.slug = 'knee';

insert into public.notes (id, item_id, title, content_md)
values ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'Reading notes', '# Phonophoresis\n- 1 MHz, 1 W/cm2');

insert into public.summaries (item_id, mode, body)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'pico', 'P: knee OA ...');

insert into public.flashcards (item_id, front, back)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Contraindication for US?', 'Malignancy over the area');

insert into public.quiz_attempts (item_id, score, max_score, weak_topics)
values ('aaaaaaaa-0000-0000-0000-000000000001', 72.5, 100, array['dosimetry','contraindications']);

insert into public.cases (id, region_id, title, steps)
values ('aaaaaaaa-0000-0000-0000-000000000003',
        (select id from public.regions where slug = 'knee'),
        '45-year-old with anterior knee pain',
        '[{"id":"s1","kind":"history","prompt":"What do you ask first?","options":[{"id":"a","text":"Aggravating factors"},{"id":"b","text":"Family history"}],"answer":"a","rationale":"Load-related pain localises the source."}]');

insert into public.case_attempts (case_id, score, max_score, completed, completed_at)
values ('aaaaaaaa-0000-0000-0000-000000000003', 80, 100, true, now());

insert into public.search_history (query, sources, filters, result_count)
values ('knee osteoarthritis phonophoresis', array['pubmed','pedro'], '{"region":"knee"}', 42);

do $$
declare
  v_items integer;
  v_notes integer;
  v_cases integer;
  v_created timestamptz;
  v_updated timestamptz;
begin
  select count(*) into v_items from public.library_items;
  select count(*) into v_notes from public.notes;
  select count(*) into v_cases from public.cases;
  if (v_items, v_notes, v_cases) <> (1, 1, 1) then
    raise exception 'user A should see 1/1/1 rows, saw %/%/%', v_items, v_notes, v_cases;
  end if;

  -- updated_at trigger
  select created_at, updated_at into v_created, v_updated
  from public.notes where id = 'aaaaaaaa-0000-0000-0000-000000000002';
  update public.notes set content_md = content_md || E'\n- 3 MHz for superficial' where id = 'aaaaaaaa-0000-0000-0000-000000000002';
  if (select updated_at from public.notes where id = 'aaaaaaaa-0000-0000-0000-000000000002') <= v_updated then
    raise exception 'updated_at trigger did not bump updated_at';
  end if;

  -- de-duplication on external_id
  begin
    insert into public.library_items (title, external_id) values ('duplicate', 'PMID:12345678');
    raise exception 'FAIL: duplicate external_id was accepted';
  exception when unique_violation then
    raise notice 'OK: external_id de-duplication enforced';
  end;

  -- url check
  begin
    insert into public.library_items (title, url) values ('bad url', 'javascript:alert(1)');
    raise exception 'FAIL: non-http url accepted';
  exception when check_violation then
    raise notice 'OK: url check rejects non-http urls';
  end;

  -- score check
  begin
    insert into public.quiz_attempts (score, max_score) values (120, 100);
    raise exception 'FAIL: score above max accepted';
  exception when check_violation then
    raise notice 'OK: score <= max_score enforced';
  end;

  -- steps must be a json array
  begin
    insert into public.cases (title, steps) values ('bad steps', '{"not":"an array"}');
    raise exception 'FAIL: object accepted for cases.steps';
  exception when check_violation then
    raise notice 'OK: cases.steps must be a json array';
  end;

  raise notice 'OK: user A CRUD, triggers and constraints behave';
end $$;
