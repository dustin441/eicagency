-- PrePass v2: keep enrollment-capture credit when Marketo merges a person (applied 2026-12-16).
--
-- Why: the enrollment capture queue stores the Marketo person id it matched at capture time. When
-- Marketo later merges that person into another record, the nightly removal step deletes the old id
-- from mk.person, and the capture no longer pointed at anyone, so its campaign credit was lost.
-- Campaign tags (UTMs) already survive merges: Marketo copies them onto the surviving record (503 of 529
-- merged people with a tag; the rest have a different tag of their own). Meta form credit survives too,
-- because mv_meta_lead_match falls back to the email. Click IDs come from the surviving record.
-- Measured before applying: 65 queue rows pointed at 62 merged-away ids; 17 surviving people with a
-- campaign tag in their capture were uncredited. Dec 1-14 alone: 10 of 134 tagged captures.
--
-- Procedure: runbooks.md section 4 (build _next, re-point dependents, swap by rename, never CASCADE).
-- The old copies are kept as *_prev_20261216; drop them by hand once you are happy.

-- 1. Final surviving id for every merged-away id (follows chains A -> B -> C).
create or replace view mk.person_id_final as
with recursive ch as (
  select r.id as old_id, r.merged_into as cur, 1 as depth
  from mk.person_removed r
  where r.reason = 'merged' and r.merged_into is not null
  union all
  select ch.old_id, r.merged_into, ch.depth + 1
  from ch
  join mk.person_removed r on r.id = ch.cur and r.reason = 'merged' and r.merged_into is not null
  where ch.depth < 10
)
select distinct on (old_id) old_id, cur as final_id, depth
from ch
order by old_id, depth desc;

comment on view mk.person_id_final is
  'Merged-away Marketo id -> final surviving id (follows merge chains). Built from mk.person_removed. Used by mv_person_assign to keep enrollment-capture credit after merges.';
revoke all on mk.person_id_final from anon, authenticated;
grant select on mk.person_id_final to service_role;

-- 2. mv_person_assign_next: same definition, enrollment-capture rows re-pointed to the surviving id.
do $$
declare
  d text := pg_get_viewdef('mk.mv_person_assign'::regclass);
  n text;
begin
  n := replace(d,
    'SELECT DISTINCT ON ((q.marketo_person_id)::text) (q.marketo_person_id)::text AS pid,',
    'SELECT DISTINCT ON ((COALESCE(fm.final_id, q.marketo_person_id))::text) (COALESCE(fm.final_id, q.marketo_person_id))::text AS pid,');
  n := replace(n,
    'FROM prepass_self_enrollment_attribution_queue q',
    'FROM (prepass_self_enrollment_attribution_queue q
             LEFT JOIN mk.person_id_final fm ON ((fm.old_id = q.marketo_person_id)))');
  n := replace(n,
    'ORDER BY (q.marketo_person_id)::text, q.first_captured_at',
    'ORDER BY (COALESCE(fm.final_id, q.marketo_person_id))::text, q.first_captured_at');
  if n = d or position('fm.final_id' in n) = 0 or position('mk.person_id_final fm' in n) = 0
     or position('ORDER BY (q.marketo_person_id)::text' in n) > 0 then
    raise exception 'mv_person_assign definition did not match the expected text; nothing created';
  end if;
  execute 'create materialized view mk.mv_person_assign_next as ' || n;
end $$;

create unique index mv_person_assign_next_pk on mk.mv_person_assign_next (id);
create index mv_person_assign_next_seg_idx on mk.mv_person_assign_next (segment);
revoke all on mk.mv_person_assign_next from anon, authenticated;
grant select on mk.mv_person_assign_next to service_role;

-- 3. mv_ad_unidentified_next on top of it (same definition).
do $$
declare
  d text := pg_get_viewdef('mk.mv_ad_unidentified'::regclass);
  n text := replace(d, 'mk.mv_person_assign a', 'mk.mv_person_assign_next a');
begin
  if n = d then raise exception 'mv_ad_unidentified definition did not match'; end if;
  execute 'create materialized view mk.mv_ad_unidentified_next as ' || n;
end $$;

create unique index mv_ad_unidentified_next_id on mk.mv_ad_unidentified_next (id);
create index mv_ad_unidentified_next_won on mk.mv_ad_unidentified_next (date_closed_won);
revoke all on mk.mv_ad_unidentified_next from anon, authenticated;
grant select on mk.mv_ad_unidentified_next to service_role;

-- 4. Re-point the dependent views (the alias keeps column references working).
do $$
declare
  v text;
  d text;
  n text;
begin
  foreach v in array array['public.prepass_v2_campaign_monthly_base', 'public.prepass_v2_segment_daily_base'] loop
    d := pg_get_viewdef(v::regclass);
    n := replace(d, 'mk.mv_person_assign mv_person_assign', 'mk.mv_person_assign_next mv_person_assign');
    if n = d then raise exception '% did not match', v; end if;
    execute format('create or replace view %s as %s', v, n);
  end loop;

  d := pg_get_viewdef('public.prepass_v2_fleet100_daily'::regclass);
  n := replace(replace(d, 'mk.mv_person_assign a', 'mk.mv_person_assign_next a'), 'mk.mv_ad_unidentified u', 'mk.mv_ad_unidentified_next u');
  if n = d then raise exception 'prepass_v2_fleet100_daily did not match'; end if;
  execute 'create or replace view public.prepass_v2_fleet100_daily as ' || n;

  d := pg_get_viewdef('public.prepass_v2_unidentified_daily'::regclass);
  n := replace(d, 'mk.mv_ad_unidentified mv_ad_unidentified', 'mk.mv_ad_unidentified_next mv_ad_unidentified');
  if n = d then raise exception 'prepass_v2_unidentified_daily did not match'; end if;
  execute 'create or replace view public.prepass_v2_unidentified_daily as ' || n;
end $$;

-- 5. Swap by rename (one transaction). Views follow the objects, not the names.
begin;
alter materialized view mk.mv_ad_unidentified rename to mv_ad_unidentified_prev_20261216;
alter index mk.mv_ad_unidentified_id rename to mv_ad_unidentified_prev_20261216_id;
alter index mk.mv_ad_unidentified_won rename to mv_ad_unidentified_prev_20261216_won;
alter materialized view mk.mv_person_assign rename to mv_person_assign_prev_20261216;
alter index mk.mv_person_assign_pk rename to mv_person_assign_prev_20261216_pk;
alter index mk.mv_person_assign_seg_idx rename to mv_person_assign_prev_20261216_seg_idx;
alter materialized view mk.mv_person_assign_next rename to mv_person_assign;
alter index mk.mv_person_assign_next_pk rename to mv_person_assign_pk;
alter index mk.mv_person_assign_next_seg_idx rename to mv_person_assign_seg_idx;
alter materialized view mk.mv_ad_unidentified_next rename to mv_ad_unidentified;
alter index mk.mv_ad_unidentified_next_id rename to mv_ad_unidentified_id;
alter index mk.mv_ad_unidentified_next_won rename to mv_ad_unidentified_won;
commit;
