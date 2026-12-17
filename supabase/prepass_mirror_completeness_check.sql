-- PrePass v2: nightly check that Marketo wins reach the warehouse (applied 2026-12-16).
--
-- Why: the 2026-12-16 QA found 93 November wins that exist in Marketo but not in the mirror (90 of them
-- people created in August 2024). The mirror's first load covered people created from 2025 on; older people
-- only arrive once they change in Marketo. The other nightly checks compare the report with the mirror,
-- so they cannot see people who never reached the mirror.
--
-- Source: public.enrollment, which a separate pipeline (prepass-offline-conversions-refresh) fills from
-- Marketo with online-enrollment people and their closed-won dates. It is an independent copy, so a win
-- there whose Marketo id is neither in mk.person nor in mk.person_removed is a person the mirror is missing.
-- It covers online enrollments only (about 40% of all wins); a gap there points to a gap everywhere.
--
-- Status: issue when a missing person was created in 2025 or later (the loader should have them);
--         warn when only people created before 2025 are missing (known gap until the pre-2025 backfill);
--         ok otherwise. Logged as check 'mirror_completeness' in prepass_integrity_log.

create or replace function public.prepass_check_mirror_completeness()
returns jsonb
language plpgsql
security definer
set search_path = public, mk, pg_catalog
as $fn$
declare
  v_total int;
  v_missing int;
  v_missing_new int;
  v_missing_old int;
  v_status text;
  v_detail text;
begin
  with e as (
    select distinct e.id_marketo::bigint as id, e."createdAt" as created_at
    from public.enrollment e
    where e."dateClosedWon" >= now() - interval '35 days'
      and e."dateClosedWon" < now() - interval '1 day'  -- give the nightly load a day
      and e.id_marketo ~ '^\d+$'
  )
  select count(*),
         count(*) filter (where p.id is null and r.id is null),
         count(*) filter (where p.id is null and r.id is null and coalesce(e.created_at, now()) >= '2025-01-01'),
         count(*) filter (where p.id is null and r.id is null and e.created_at < '2025-01-01')
    into v_total, v_missing, v_missing_new, v_missing_old
  from e
  left join mk.person p on p.id = e.id
  left join mk.person_removed r on r.id = e.id;

  v_status := case when v_missing_new > 0 then 'issue' when v_missing_old > 0 then 'warn' else 'ok' end;
  v_detail := format('%s of %s online-enrollment wins (last 35 days) are missing from the mirror: %s created 2025 or later, %s created before 2025',
                     v_missing, v_total, v_missing_new, v_missing_old);

  insert into public.prepass_integrity_log (check_name, status, detail, action)
  values ('mirror_completeness', v_status, v_detail, case when v_status = 'issue' then 'opened issue' else null end);

  if v_status = 'issue' then
    insert into public.prepass_integrity_issues (dedupe_key, check_name, title, body, opened_at, last_seen_at)
    values ('mirror_completeness', 'mirror_completeness',
            'PrePass v2: Marketo wins missing from the warehouse',
            v_detail || '. People created in 2025 or later should always be in mk.person: check the nightly Marketo load (mk.sync_run) and mk.person_removed. See docs/prepass-reporting-v2/qa-and-health.md.',
            now(), now())
    on conflict (dedupe_key) where resolved_at is null
    do update set last_seen_at = now(), body = excluded.body;
  else
    update public.prepass_integrity_issues set resolved_at = now()
    where dedupe_key = 'mirror_completeness' and resolved_at is null;
  end if;

  return jsonb_build_object('status', v_status, 'checked', v_total, 'missing', v_missing,
                            'missing_2025_on', v_missing_new, 'missing_pre_2025', v_missing_old);
end
$fn$;

revoke all on function public.prepass_check_mirror_completeness() from public, anon, authenticated;
grant execute on function public.prepass_check_mirror_completeness() to service_role;

select cron.schedule('prepass-mirror-completeness-check', '15 10 * * *', $$select public.prepass_check_mirror_completeness()$$);
