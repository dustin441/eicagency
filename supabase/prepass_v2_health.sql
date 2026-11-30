-- PrePass V2 accuracy health check. One row per check; status is ok / warn / fail.
-- Run: select * from public.prepass_v2_health();
-- Rollback: drop function public.prepass_v2_health();
create or replace function public.prepass_v2_health()
returns table(check_name text, status text, detail text)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
set statement_timeout = '30s'
as $$
declare
  v_last_ok timestamptz;
  v_person_max timestamptz;
  v_meta date;
  v_goog date;
  v_mt numeric; v_mu numeric; v_gt numeric; v_gu numeric;
  v_q_stuck int;
  v_q_total int; v_q_ok int;
begin
  -- 1. Marketo mirror ran successfully in the last 30 hours
  select max(finished_at) into v_last_ok from mk.sync_run where status = 'ok';
  return query select 'marketo_mirror_ran',
    case when v_last_ok > now() - interval '30 hours' then 'ok' when v_last_ok > now() - interval '54 hours' then 'warn' else 'fail' end,
    'last successful load ' || coalesce(v_last_ok::text, 'never');

  -- 2. Newest Marketo person is recent
  select max(created_at) into v_person_max from mk.person;
  return query select 'marketo_new_people',
    case when v_person_max > now() - interval '48 hours' then 'ok' when v_person_max > now() - interval '96 hours' then 'warn' else 'fail' end,
    'newest person ' || coalesce(v_person_max::text, 'none');

  -- 3. Summaries rebuilt after the last load (funnel covers the newest person)
  return query select 'summaries_current',
    case when (select max(created_at) from mk.mv_person_assign) >= v_person_max - interval '3 days' then 'ok' else 'fail' end,
    'summary newest ' || coalesce((select max(created_at)::text from mk.mv_person_assign), 'none');

  -- 4. Ad spend is fresh
  select max(date) into v_meta from meta_campaigns;
  select max(date) into v_goog from google_campaigns;
  return query select 'meta_spend_fresh',
    case when v_meta >= current_date - 2 then 'ok' when v_meta >= current_date - 4 then 'warn' else 'fail' end, 'latest day ' || coalesce(v_meta::text, 'none');
  return query select 'google_spend_fresh',
    case when v_goog >= current_date - 2 then 'ok' when v_goog >= current_date - 4 then 'warn' else 'fail' end, 'latest day ' || coalesce(v_goog::text, 'none');

  -- 5. Month-to-date spend that does not map to a segment (should be near zero)
  with m as (select distinct on (platform, match_key) platform, match_key from prepass_campaign_map where status <> 'rejected')
  select coalesce(sum(spend), 0), coalesce(sum(spend) filter (where not exists (
           select 1 from m where m.platform ilike 'meta%' and m.match_key in (campaign_id::text, regexp_replace(lower(coalesce(campaign_name, '')), '[^a-z0-9]', '', 'g')))), 0)
    into v_mt, v_mu from meta_campaigns where date >= date_trunc('month', current_date);
  with m as (select distinct on (platform, match_key) platform, match_key from prepass_campaign_map where status <> 'rejected')
  select coalesce(sum(cost), 0), coalesce(sum(cost) filter (where not exists (
           select 1 from m where m.platform ilike 'google%' and m.match_key in (campaign_id::text, regexp_replace(lower(coalesce(campaign_name, '')), '[^a-z0-9]', '', 'g')))), 0)
    into v_gt, v_gu from google_campaigns where date >= date_trunc('month', current_date);
  return query select 'spend_mapped_to_segments',
    case when (v_mu + v_gu) <= 0.01 * greatest(v_mt + v_gt, 1) then 'ok' when (v_mu + v_gu) <= 0.05 * greatest(v_mt + v_gt, 1) then 'warn' else 'fail' end,
    'unmapped this month: Meta $' || round(v_mu) || ' of $' || round(v_mt) || ', Google $' || round(v_gu) || ' of $' || round(v_gt) || ' (new campaigns need a row in prepass_campaign_map)';

  -- 6. Enrollment capture: how many captures (3 to 14 days old) reached a Marketo person, and any stuck even though the person exists.
  -- (People who typed an email but never finished enrolling never reach Marketo, so a plain backlog count is not a fault.)
  select count(*), count(*) filter (where status = 'reconciled') into v_q_total, v_q_ok
    from public.prepass_self_enrollment_attribution_queue
   where first_captured_at < now() - interval '3 days' and first_captured_at >= now() - interval '14 days';
  select count(*) into v_q_stuck from public.prepass_self_enrollment_attribution_queue
   where status in ('retry', 'pending', 'new') and marketo_person_id is not null and created_at < now() - interval '2 days';
  return query select 'enrollment_capture_queue',
    case when (v_q_total >= 30 and v_q_ok < 0.45 * v_q_total) or v_q_stuck >= 25 then 'fail'
         when (v_q_total >= 30 and v_q_ok < 0.60 * v_q_total) or v_q_stuck >= 1 then 'warn' else 'ok' end,
    round(100.0 * v_q_ok / greatest(v_q_total, 1)) || '% of captures 3 to 14 days old reached a Marketo person (' || v_q_ok || ' of ' || v_q_total || '); '
      || v_q_stuck || ' stuck although the person exists';
end $$;
revoke all on function public.prepass_v2_health() from public, anon, authenticated;
grant execute on function public.prepass_v2_health() to service_role;
