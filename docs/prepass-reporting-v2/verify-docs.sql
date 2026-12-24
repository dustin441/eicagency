-- Run in the Supabase SQL editor (project hdaftbqteexugqakgdbx) after changing v2.
-- Each query says what the docs claim. If the answer differs, fix the doc (or the database).

-- 1. The credit tiers exist in mk.mv_person_assign (docs: tag, Meta lead form, enrollment, call, Google click ID)
select count(*) filter (where via_meta) via_meta, count(*) filter (where via_enroll) via_enroll,
       count(*) filter (where via_call) via_call, count(*) filter (where via_gclid) via_gclid
from mk.mv_person_assign;

-- 2. Objects the docs name must exist (every row should say true)
select name, to_regclass(name) is not null as exists_now from (values
  ('mk.person'), ('mk.person_clickid'), ('mk.mv_person_assign'), ('mk.mv_ad_unidentified'), ('mk.mv_meta_lead_match'),
  ('public.prepass_campaign_map'), ('public.prepass_gclid_campaign'), ('public.prepass_self_enrollment_attribution_queue'),
  ('public.prepass_v2_segment_daily'), ('public.prepass_v2_campaign_monthly'), ('public.prepass_v2_data_status'),
  ('public.prepass_v2_ads_overall_daily'), ('public.prepass_v2_unidentified_daily'), ('public.prepass_enrollment_capture_by_path'),
  ('public.prepass_v2_fleet100_daily')
) t(name);

-- 2b. Segment = credited campaign's segment (docs: fleet size does not move people, since 2026-12-04). Must be 0.
select count(*) as segment_not_from_campaign from mk.mv_person_assign where segment is not null and segment is distinct from cs;

-- 2c. Meta placement sources read as Meta (docs: attribution-logic.md, Channel). Must be true.
select mk.channel('Website', null, 'Facebook_Mobile_Feed') = 'paid_social' as placement_is_paid_social;

-- 3. The nightly refresh order the docs list (docs: ..., mv_person_assign, mv_ad_unidentified, mv_stage_nurture)
select position('mv_ad_unidentified' in pg_get_functiondef('mk.refresh_summaries'::regproc)) > 0 as refresh_includes_unidentified,
       position('refresh_person_clickid' in pg_get_functiondef('mk.refresh_summaries'::regproc)) > 0 as refresh_includes_clickid;

-- 4. Invariants (docs: qa-and-health.md). Both numbers must be equal and the last two 0.
select (select sum(closed_won) from public.prepass_v2_segment_daily where day >= current_date-30 and day < current_date) segment_rows_incl_unidentified,
       (select sum(identified_closed_won + unidentified_closed_won) from public.prepass_v2_ads_overall_daily where day >= current_date-30 and day < current_date) overall_view,
       (select count(*) from mk.mv_ad_unidentified u join mk.mv_person_assign a using(id) where a.segment is not null) overlap_with_credited,
       (select count(*) - count(distinct id) from mk.mv_ad_unidentified) duplicate_ids;

-- 5. Product lines docs say live inside SMB
select product, segment, count(*) map_rows from public.prepass_campaign_map where status <> 'rejected' and product is not null group by 1,2 order by 1,2;

-- 6. Click-ID guard (docs: 'null' and other placeholders never count). Must return false.
select mk.valid_clickid('null') as null_text_counts, mk.valid_clickid('abc') as short_counts;

-- 7. Hermes views carry ADS_UNIDENTIFIED (docs: yes)
select count(*) > 0 as hermes_view_has_unidentified from public.prepass_v2_segment_daily where segment = 'ADS_UNIDENTIFIED';

-- 8. Placeholder trigger on the capture queue is in place
select count(*) = 1 as trigger_present from pg_trigger where tgname = 'prepass_clean_attribution_before' and not tgisinternal;

-- 9. Scheduled jobs inside Supabase (docs list the pg_cron jobs, including prepass-meta-lead-arrival-check at 5 10 * * *, prepass-marketo-removals-check at 10 10 * * * and prepass-mirror-completeness-check at 15 10 * * *; the Marketo load and refresh are on the VPS)
select jobname, schedule, active from cron.job order by 1;

-- 10. Meta lead-form arrival check exists and is scheduled (docs: qa-and-health.md, meta_lead_arrival). Both true.
select to_regprocedure('public.prepass_check_meta_lead_arrival()') is not null as check_exists,
       exists (select 1 from cron.job where jobname = 'prepass-meta-lead-arrival-check' and active) as check_scheduled;

-- 11. Sales Overview returns the list-import count (docs: data-dictionary.md). Must be true.
select (public.prepass_sales_overview(current_date - 7, current_date - 1) ? 'imports') as sales_overview_has_imports;

-- 12. Readout context ledger (docs: data-dictionary.md client_reporting_context; decisions-and-lessons 12-08). Both true.
select exists (select 1 from public.client_reporting_context where client_key = 'prepass' and context_key = '2026-11-meta-lead-form-connector-outage' and status = 'approved') as outage_note_approved,
       not exists (select 1 from public.client_reporting_context where client_key = 'prepass' and status = 'approved' and context_key like '2026-07-abm-%') as v1_notes_retired;

-- 13. Merged and deleted people are removed (docs: runbooks.md 16, data-dictionary.md mk.person_removed). All true.
select to_regclass('mk.person_removed') is not null as removed_table_exists,
       to_regprocedure('mk.record_person_removals(jsonb,boolean,integer)') is not null as removal_function_exists,
       exists (select 1 from cron.job where jobname = 'prepass-marketo-removals-check' and active) as ran_check_scheduled,
       not exists (select 1 from mk.person p join mk.person_removed r on r.id = p.id) as none_left_in_mirror,
       exists (select 1 from public.prepass_integrity_log where check_name = 'marketo_removals' and status = 'ok' and run_at > now() - interval '26 hours') as ran_recently;

-- 14. Google Display, YouTube and Demand Gen are paid; Meta placements stay paid; plain google stays organic (docs: attribution-logic.md, Channel and Unidentified ads). All true.
select mk.channel('Website', 'display', 'google') = 'paid_other' as google_display_paid,
       mk.channel('Website', 'paid', 'youtube') = 'paid_other' as youtube_paid,
       mk.channel(null, 'cpc', 'google,google') = 'paid_search' as joined_values_read,
       mk.channel('Website', null, 'google') = 'organic_inbound' as plain_google_organic,
       mk.channel('Website', null, 'Instagram_Feed') = 'paid_social' as meta_placement_paid,
       not exists (select 1 from pg_depend d join pg_rewrite r on r.oid = d.objid where to_regclass('mk.mv_ad_unidentified_prev') is not null and d.refobjid = to_regclass('mk.mv_ad_unidentified_prev') and r.ev_class <> d.refobjid) as nothing_reads_prev;

-- 15. Enrollment credit follows Marketo merges; mirror completeness check is live (docs: runbooks.md 16, qa-and-health.md mirror_completeness). All true.
select to_regclass('mk.person_id_final') is not null as merge_map_exists,
       position('person_id_final' in pg_get_viewdef('mk.mv_person_assign'::regclass)) > 0 as assign_uses_merge_map,
       to_regprocedure('public.prepass_check_mirror_completeness()') is not null as completeness_check_exists,
       exists (select 1 from cron.job where jobname = 'prepass-mirror-completeness-check' and active) as completeness_check_scheduled,
       not exists (select 1 from pg_depend d join pg_rewrite r on r.oid = d.objid where to_regclass('mk.mv_person_assign_prev_20261216') is not null and d.refobjid = to_regclass('mk.mv_person_assign_prev_20261216') and r.ev_class <> d.refobjid and r.ev_class not in (coalesce(to_regclass('mk.mv_ad_unidentified_prev'), 0::regclass), coalesce(to_regclass('mk.mv_ad_unidentified_prev_20261216'), 0::regclass))) as only_old_copies_read_prev;

-- 16. Campaign rows add up to segment spend (docs: decisions-and-lessons 12-24). Every row true.
with r as (select s, public.prepass_segment_report(s, '2026-12-01', '2026-12-10') j from unnest(array['SMB','ABM','FD360']) s)
select s, abs((j->>'segment_spend')::numeric - (select coalesce(sum((x->>'spend')::numeric), 0) from jsonb_array_elements(j->'campaigns') x where x->>'campaign_segment' = s)) <= 5 as rows_add_up
from r;

-- 17. Sales Overview results are precomputed (docs: decisions-and-lessons 12-24). All true.
select to_regprocedure('public.prepass_sales_report(text,date,date)') is not null as report_function_exists,
       exists (select 1 from cron.job where jobname = 'prepass-sales-report-warm' and active) as warm_job_scheduled;

-- 18. Online enrollment index is live and the tracking report filters on it (docs: decisions-and-lessons 12-24). All true.
select to_regclass('mk.person_online_enrollment_created_idx') is not null as index_exists,
       position('p.created_at >= v_start' in pg_get_functiondef('public.prepass_enrollment_tracking(date,date)'::regprocedure)) > 0 as tracking_filters_person_dates;
