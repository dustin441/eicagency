-- PrePass v2: people Marketo merged away or deleted (applied 2026-12-10).
--
-- Why: the nightly Marketo load (VPS, 06:30 UTC) only adds and updates people. When Marketo merges two
-- records, the losing record disappears from Marketo but stayed in mk.person, so both records counted as
-- leads. QA on 2026-12-10 found 98 of the 2,123 ad-credited people created since Nov 1 no longer exist in
-- Marketo (95 were merge losers). None had reached SQL or closed won, so only leads and MQLs were high.
--
-- How: n8n workflow "PrePass Marketo removed people (nightly)" (id FFYCkXyGwMTA4odV, 05:40 UTC, before the
-- 06:30 load and refresh) reads Marketo's Merge Leads activities (type 32) and deleted-leads feed for the last
-- 3 days, looks up every ad-credited person created in the last 60 days by id, and calls
-- mk.record_person_removals(). That function records each id in mk.person_removed, keeps a copy of the
-- mk.person row, and deletes it from mk.person. The 06:30 refresh then rebuilds every summary without them.
-- A manual run of the workflow is a dry run (records ids, removes nothing). Restore: runbooks.md section 16.

create table if not exists mk.person_removed (
  id           bigint primary key,                 -- Marketo person id that no longer exists
  reason       text not null check (reason in ('merged','deleted','not_found')),
  merged_into  bigint,                              -- surviving person id, for merges
  removed_at   timestamptz,                         -- when Marketo merged or deleted it (activity date)
  source       text not null,                       -- merge_feed | deleted_feed | id_check
  detected_at  timestamptz not null default now(),
  applied_at   timestamptz,                         -- when the row was removed from mk.person
  person_row   jsonb                                -- copy of the mk.person row, for restore
);
revoke all on mk.person_removed from anon, authenticated;

create or replace function mk.record_person_removals(p_rows jsonb, p_apply boolean default true, p_max_delete int default 1000)
returns jsonb
language plpgsql
as $fn$
declare
  v_new int;
  v_pending int;
  v_pending_nf int;
  v_removed int := 0;
begin
  insert into mk.person_removed (id, reason, merged_into, removed_at, source)
  select (r->>'id')::bigint,
         r->>'reason',
         case when (r->>'merged_into') ~ '^\d+$' then (r->>'merged_into')::bigint end,
         nullif(r->>'removed_at','')::timestamptz,
         coalesce(nullif(r->>'source',''), 'n8n')
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  where (r->>'id') ~ '^\d+$' and r->>'reason' in ('merged','deleted','not_found')
  on conflict (id) do nothing;
  get diagnostics v_new = row_count;

  select count(*), count(*) filter (where r.reason = 'not_found')
    into v_pending, v_pending_nf
  from mk.person_removed r join mk.person p on p.id = r.id;

  if not p_apply then
    return jsonb_build_object('status','dry_run','recorded_new',v_new,'to_remove',v_pending,'to_remove_not_found',v_pending_nf);
  end if;

  -- Safety limit: a broken feed must not empty the mirror. Over the limit, nothing is removed and an issue opens.
  if v_pending > p_max_delete then
    insert into public.prepass_integrity_log (check_name, status, detail, action)
    values ('marketo_removals', 'issue',
            format('%s merged or deleted people waiting to be removed, above the limit of %s; nothing removed', v_pending, p_max_delete),
            'opened issue');
    insert into public.prepass_integrity_issues (dedupe_key, check_name, title, body, opened_at, last_seen_at)
    values ('marketo_removals', 'marketo_removals',
            'PrePass v2: unusually many Marketo removals waiting',
            format('%s people in the mirror are marked merged or deleted in Marketo, above the safety limit of %s. Nothing was removed. Check mk.person_removed (applied_at is null) before raising the limit (runbooks.md section 16).', v_pending, p_max_delete),
            now(), now())
    on conflict (dedupe_key) where resolved_at is null
    do update set last_seen_at = now(), body = excluded.body;
    return jsonb_build_object('status','over_limit','recorded_new',v_new,'to_remove',v_pending);
  end if;

  with del as (
    delete from mk.person p
    using mk.person_removed r
    where r.id = p.id
    returning p.*
  )
  update mk.person_removed r
     set person_row = coalesce(r.person_row, to_jsonb(d)),
         applied_at = now()
    from del d
   where d.id = r.id;
  get diagnostics v_removed = row_count;

  update mk.person_removed set applied_at = now() where applied_at is null;

  insert into public.prepass_integrity_log (check_name, status, detail, action)
  values ('marketo_removals', 'ok',
          format('%s merged or deleted people removed from the mirror (%s new from Marketo this run)', v_removed, v_new), '');

  update public.prepass_integrity_issues set resolved_at = now()
  where dedupe_key = 'marketo_removals' and resolved_at is null;

  return jsonb_build_object('status','applied','recorded_new',v_new,'removed',v_removed);
end
$fn$;
revoke all on function mk.record_person_removals(jsonb, boolean, int) from public, anon, authenticated;

-- Opens an issue when the nightly removal run did not log in the last 26 hours (n8n failed or did not run).
create or replace function public.prepass_check_marketo_removals_ran()
returns jsonb
language plpgsql
as $fn$
declare
  v_last timestamptz;
begin
  select max(run_at) into v_last from public.prepass_integrity_log
  where check_name = 'marketo_removals' and status = 'ok';

  if v_last is null or v_last < now() - interval '26 hours' then
    insert into public.prepass_integrity_issues (dedupe_key, check_name, title, body, opened_at, last_seen_at)
    values ('marketo_removals_ran', 'marketo_removals',
            'PrePass v2: nightly Marketo removals did not run',
            format('No successful marketo_removals run since %s. Check the n8n workflow "PrePass Marketo removed people (nightly)" (05:40 UTC). Until it runs, people Marketo merges keep counting in v2.', coalesce(to_char(v_last at time zone 'America/Phoenix','Mon DD HH24:MI') || ' Arizona', 'never')),
            now(), now())
    on conflict (dedupe_key) where resolved_at is null
    do update set last_seen_at = now(), body = excluded.body;
    return jsonb_build_object('status','issue','last_ok',v_last);
  end if;

  update public.prepass_integrity_issues set resolved_at = now()
  where dedupe_key = 'marketo_removals_ran' and resolved_at is null;
  return jsonb_build_object('status','ok','last_ok',v_last);
end
$fn$;
revoke all on function public.prepass_check_marketo_removals_ran() from public, anon, authenticated;
grant execute on function public.prepass_check_marketo_removals_ran() to service_role;

select cron.schedule('prepass-marketo-removals-check', '10 10 * * *', $cron$select public.prepass_check_marketo_removals_ran();$cron$);
