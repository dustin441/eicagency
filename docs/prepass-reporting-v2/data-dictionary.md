# Data dictionary

Project: Supabase "PrePass Ad Assistant" (`hdaftbqteexugqakgdbx`). Everything below is service-role only (anon and authenticated are revoked) unless stated.

## Marketo mirror (schema `mk`)

| Object | Kind | What it is |
|---|---|---|
| `mk.person` | table | One row per Marketo person. Key columns: `id`, `email`, `created_at`, `lead_source`, `utm_source`, `utm_medium`, `utm_campaign`, `date_mql`, `date_sql`, `date_closed_won`, `lifecycle_stage`, `synced_at`, and `raw` (jsonb of every non-empty field). Holds every Marketo person (about 653,000 on 2026-12-24, after the 2026-12-18 removal of a deleted 79,901-person list import; people created before 2025 were backfilled on 2026-12-17). Updated by the daily incremental load; a person's `synced_at` is the last time they changed. The load never removes anyone: people Marketo merges away or deletes are removed nightly at 05:40 UTC (`mk.person_removed`) |
| `mk.person_clickid` | table | One row per person with a Google or Meta click ID: `g`, `f` flags (valid IDs only) and `gclid` (the Google value). Kept current by `mk.refresh_person_clickid()` (people synced in the last 3 days) |
| `mk.activity`, `mk.activity_default`, `mk.activity_type` | tables | Marketo activities (opportunity add/update custom activities, from 2025-05). `activity_type` is empty |
| `mk.email_touch` | table | Email sends, bounces, unsubscribes, opens, clicks (history is still back-filling) |
| `mk.opportunity`, `mk.opportunity_role`, `mk.company`, `mk.program`, `mk.program_member` | tables | Opportunities and companies mirrored from Marketo; programs are largely empty |
| `mk.funnel_daily`, `mk.email_performance_daily` | tables | Daily rollups |
| `mk.person_removed` | table | People Marketo merged away (`reason` merged, with `merged_into`), deleted, or no longer returns by id (`not_found`). `person_row` keeps a copy of the removed `mk.person` row and `applied_at` says when it was removed. Filled nightly by n8n "PrePass Marketo removed people (nightly)" through `mk.record_person_removals(rows jsonb, apply boolean, max_delete int)`; restore with runbooks.md section 16. Since 2026-12-10 |
| `mk.person_id_final` | view | Merged-away Marketo id (`old_id`) to the final surviving id (`final_id`), following merge chains in `mk.person_removed`. `mv_person_assign` uses it so an enrollment capture stored under a merged-away id counts for the survivor. Since 2026-12-16 |
| `mk.sync_run`, `mk.checkpoint`, `mk.refresh_log` | tables | Load receipts, how far each object is covered, and the history of `refresh_summaries()` runs (look here to confirm the nightly refresh was "ok") |
| `mk.v_person_funnel` | view | Slow live funnel view. Use the materialized versions instead |
| `mk.mv_person_funnel` | mat. view | One row per person with channel and stage dates; `channel` comes from `mk.channel(lead_source, medium, source)` |
| `mk.mv_person_segments` | mat. view | Fleet size and band per person |
| `mk.mv_person_phone` | mat. view | Person to normalized 10-digit phone (for call matching) |
| `mk.mv_person_opp`, `mk.mv_person_pipeline`, `mk.mv_cohort`, `mk.mv_stage_events`, `mk.mv_stage_nurture` | mat. views | Opportunity paths, pipeline, cohorts, stage events, nurture exposure (Sales Overview) |
| `mk.mv_meta_lead_match` | mat. view | Each Meta lead matched to a Marketo person (exact id, else email hash) |
| **`mk.mv_person_assign`** | mat. view | **The credit logic.** One row per person: `segment` (always the credited campaign's segment, equal to `cs` when reported), `label` (campaign), `cs`, flags `via_meta`, `via_enroll`, `via_call`, `via_gclid`, `fleet100` (100+ vehicles; reporting only, does not set the segment), stage dates |
| **`mk.mv_ad_unidentified`** | mat. view | People with no segment and an ad signal: `platform`, `signal`, `confidence`. Rules in attribution-logic.md. Rebuilt 2026-12-15 (Google Display, YouTube, Demand Gen; original UTM source). The previous version is kept as `mk.mv_ad_unidentified_prev` until dropped by hand |
| Functions | | `mk.refresh_summaries()`, `mk.refresh_person_clickid()`, `mk.valid_clickid(text)`, `mk.channel(...)`, `mk.refresh_funnel()` |

## Reporting layer (schema `public`)

| Object | Kind | What it is |
|---|---|---|
| `prepass_campaign_map` | table | Campaign to segment, label and product. See attribution-logic.md |
| `prepass_gclid_campaign` | table | Google click ID to campaign, from the nightly lookup |
| `prepass_self_enrollment_attribution_queue` | table | Enrollment capture queue. See enrollment-capture.md |
| `prepass_enrollment_capture_by_path` | view | Captures by day and path, with match and click-ID counts |
| `prepass_meta_lead_identity` | table | Meta lead ids with hashed identities, loaded by an n8n workflow |
| `meta_campaigns`, `google_campaigns` | tables | Daily campaign spend, clicks, impressions, conversions; column `"Product"` is the ad platform's product label |
| `call_google` | table | Google ad calls; usable caller phone numbers exist from 2026-08 |
| `enrollment` | table | PrePass enrollment records with `id_marketo` (99% covered); its click and UTM columns are almost always the text `null`, so it is not used for attribution |
| `budgets` | table | Monthly budget per segment (editable on the dashboard) |
| `prepass_v2_segment_daily_base`, `prepass_v2_campaign_monthly_base` | views | The v2 counts by day and segment, and by month, segment and campaign (people from `mv_person_assign`, spend from the raw tables) |
| **`prepass_v2_segment_daily`**, **`prepass_v2_campaign_monthly`** | views | The two Hermes views: the base views plus rows with segment `ADS_UNIDENTIFIED` (leads, MQL, SQL, closed won; no spend) |
| `prepass_v2_unidentified_daily` | view | Unidentified ads by day, platform and confidence |
| `prepass_v2_ads_overall_daily` | view | Spend, identified and unidentified counts per day (all-ads tie-out) |
| `prepass_v2_fleet100_daily` | view | People with a 100+ fleet by lead day, `source_segment` (SMB, ABM, FD360, `ADS_UNIDENTIFIED` or `NOT_FROM_ADS`), `source` (campaign, or channel such as `sales_outbound`, `event`), `fleet_band`; `leads` and how many of them reached MQL, SQL, closed won so far. Not a segment |
| `prepass_v2_data_status` | view | Freshness stamps and plain-language usage notes for agents |
| `prepass_v2_docs` | table | Empty and unused (an earlier idea to mirror these docs for agents; dropped). Safe to remove |
| `prepass_integrity_log`, `prepass_integrity_issues` | tables | Nightly check results and open issues (ClickUp tasks are created from open issues) |
| `prepass_sales_readout`, `prepass_sales_notes`, `prepass_weekly_readout`, `prepass_monthly_readout` | tables | Written summaries shown or sent by the dashboard and n8n. The weekly (`kI8sFph45D0TKOm3`, Mondays 9:30 am Arizona) and monthly (`gqC5gEuLJVCzYYMH`, the 1st 9:45 am Arizona) n8n readouts read `get_prepass_period_comparison`, ClickUp comments (skipping the automated health alerts) and `client_reporting_context` |
| `client_reporting_context` | table | Approved notes the readouts must apply (`client_key = 'prepass'`, `status = 'approved'`): measurement changes, strategy shifts and data events, each with dates, `comparison_impact` (`none`, `directional`, `not_comparable`) and client-safe wording. Add a row whenever something changes how a period should be read; mark old rows `superseded` |
| Functions used by the dashboard | | `prepass_segment_report`, `prepass_segment_extras`, `prepass_segment_media`, `prepass_segment_platform_spend`, `prepass_segment_crossover` (empty since 2026-12-04; no longer called by the dashboard), `prepass_fleet100_summary` (ABM page: 100+ fleets by source), `prepass_unidentified_ads`, `prepass_fd360_quality`, `prepass_enrollment_tracking`, `prepass_sales_overview` (returns `imports`: people created in the period by list import, since 2026-12-07), `prepass_sales_yoy`, `prepass_stage_journey`, `prepass_email_touchpoints`, `prepass_conversion_paths`, `prepass_call_campaigns`, `prepass_opportunity_paths`, `prepass_sales_focus_facts`, `prepass_v2_health` |
| `prepass_check_meta_lead_arrival()` | function | Nightly check (pg_cron 10:05 UTC) that Meta lead-form leads reach Marketo; writes `prepass_integrity_log` and the `meta_lead_arrival` issue |
| `prepass_check_mirror_completeness()` | function | Nightly check (pg_cron 10:15 UTC) that online-enrollment wins in `public.enrollment` are in the mirror; writes `prepass_integrity_log` (`mirror_completeness`) and opens or resolves the issue. Since 2026-12-16 |
| `prepass_sales_report(fn, start, end)`, `prepass_sales_report_cache` | function, table | Precomputed Sales Overview results: one row per report function and date range, with `computed_at`, `refresh_id` and `compute_ms`. To force a recompute, delete the rows |
| `mk.person_online_enrollment_created_idx` | index | Online Enrollment people by created date. Used by `prepass_spend_vs_enrollment` and `prepass_enrollment_tracking`. SQL: `supabase/prepass_person_online_enrollment_index.sql` |
| Other functions | | `prepass_gclid_pending`, `prepass_gclid_upsert` (click-ID lookup), `prepass_clean_attribution` and its trigger (placeholder cleaning), `get_prepass_period_comparison` (weekly and monthly readouts) |

SQL for the functions is mirrored in `supabase/` (for example `prepass_segment_report.sql`, `prepass_unidentified_ads.sql`). The database is the real source: when in doubt, read `pg_get_functiondef`.

## Other PrePass pipelines (not read by v2)

These sit beside v2. Do not change them unless you own that pipeline, and do not treat them as v2 inputs.

- ABM fleet pipeline: `prepass_large_fleet_*`, `prepass_qualified_fleet_leads`, `prepass_marketo_fleet_enrichment`.
- Original (V1) reporting: `master_marketing_performance` and its refresh gate (`prepass_completion_gate`, `prepass_refresh_reporting`), `prepass_monthly_publications*`. `master_marketing_performance` stopped refreshing on 2026-11-16 because Marketo's export quota was exhausted by the v2 back-fill; the cause was found 2026-11-24 (status after that not rechecked here).
- Google offline conversions and Meta CRM events: `prepass_google_offline_conversions`, `prepass_google_smb_offline_candidates`, `prepass_meta_crm_event_queue`, pg_cron job `prepass-offline-conversions-refresh`.
- Call ingestion: `prepass_call_*`, `prepass_calls_ingest_v2`.
- Older attribution helpers: `prepass_campaign_name_aliases`, `prepass_utm_campaign_attribution`, `prepass_resolve_paid_attribution`.
- Form and GA4 tables: `prepass_abm_form_submissions`, `prepass_smb_form_submissions`, `prepass_ga4_daily`, `prepass_google_extensions`, `prepass_creative_ai_insights`.
- `docs/prepass-marketo-mirror-operations.md` describes an abandoned design and is superseded by this folder.
