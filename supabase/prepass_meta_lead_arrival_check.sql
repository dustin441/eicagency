-- PrePass Reporting v2: daily check that Meta lead-form leads are reaching Marketo (added 2026-12-07).
--
-- Why: from Nov 27, 2026 about 2 pm Arizona time, new Meta lead-form leads stopped being created in Marketo
-- (they had arrived through Marketo's web service API). Before that about 97% of form leads were found in Marketo
-- by email; afterwards about 40%, and only the existing contacts. Nothing checked this, so it ran for ten days.
--
-- What: counts Meta lead-form leads 1 to 5 days old (public.prepass_meta_lead_identity, pulled from Meta) and how many
-- are found in the Marketo mirror (mk.mv_meta_lead_match). Under 80% with at least 15 leads opens an issue in
-- prepass_integrity_issues (dedupe key meta_lead_arrival); the n8n workflow "PrePass Data Integrity: open issues to
-- ClickUp" turns it into a ClickUp task. A later passing run resolves it. Every run writes one prepass_integrity_log row.
-- Runs at 10:05 UTC, after the 06:35 Marketo load and the 09:30 integrity job.
--
-- Rollback: select cron.unschedule('prepass-meta-lead-arrival-check'); drop function public.prepass_check_meta_lead_arrival();

create or replace function public.prepass_check_meta_lead_arrival()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, mk
set statement_timeout = '60s'
as $$
declare
  v_forms int;
  v_found int;
  v_share numeric;
  v_status text;
  v_detail text;
  v_last_found timestamptz;
begin
  -- Qualify the column: in PL/pgSQL a bare "found" is the built-in FOUND variable (failed 2026-12-08 10:05 UTC).
  select count(*), count(*) filter (where m.found)
    into v_forms, v_found
  from mk.mv_meta_lead_match m
  where m.lead_created_at >= now() - interval '5 days' and m.lead_created_at < now() - interval '1 day';

  -- The connector's own signature in Marketo: lead source Advertisement, UTM source facebook, created by the API.
  select max(created_at) into v_last_found
  from mk.person
  where lead_source = 'Advertisement' and lower(utm_source) = 'facebook' and original_source_type = 'Web service API';

  v_share := case when v_forms > 0 then round(100.0 * v_found / v_forms) end;
  v_status := case when v_forms >= 15 and v_share < 80 then 'issue' else 'ok' end;
  v_detail := format('%s of %s Meta lead-form leads 1 to 5 days old are in Marketo (%s%%; normally about 97%%). Newest person the Meta connector created in Marketo: %s.',
                     v_found, v_forms, coalesce(v_share::text, 'n/a'), coalesce(to_char(v_last_found at time zone 'America/Phoenix', 'Mon DD HH24:MI') || ' Arizona', 'none'));

  insert into public.prepass_integrity_log (run_at, check_name, status, detail, action)
  values (now(), 'meta_lead_arrival', v_status, v_detail, case when v_status = 'issue' then 'opened issue' else '' end);

  if v_status = 'issue' then
    insert into public.prepass_integrity_issues (dedupe_key, check_name, title, body, opened_at, last_seen_at)
    values ('meta_lead_arrival', 'meta_lead_arrival',
            format('Meta lead-form leads are not reaching Marketo (%s%% arrived)', v_share),
            v_detail || E'\nCheck the Meta Lead Ads connection into Marketo (it creates people through the Marketo API) and the n8n workflow "Meta Lead Ads → Marketo Attribution Enrichment". Missing leads can be downloaded from Meta for 90 days.',
            now(), now())
    on conflict (dedupe_key) where resolved_at is null
    do update set last_seen_at = now(), body = excluded.body, title = excluded.title;
  else
    update public.prepass_integrity_issues set resolved_at = now()
    where dedupe_key = 'meta_lead_arrival' and resolved_at is null;
  end if;

  return jsonb_build_object('status', v_status, 'forms', v_forms, 'found', v_found, 'share', v_share, 'detail', v_detail);
end;
$$;

revoke all on function public.prepass_check_meta_lead_arrival() from public, anon, authenticated;
grant execute on function public.prepass_check_meta_lead_arrival() to service_role;

select cron.schedule('prepass-meta-lead-arrival-check', '5 10 * * *', $cron$select public.prepass_check_meta_lead_arrival();$cron$);
