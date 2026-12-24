# Architecture

## Data flow

```
Marketo (people, lifecycle dates, opportunities, activities)
   | nightly bulk export, loader on the main VPS
   v
Supabase schema mk (mirror)  <-- Google Ads / Meta spend tables (public.google_campaigns, public.meta_campaigns)
   |                         <-- Google ad calls (public.call_google)
   |                         <-- Meta lead identities (public.prepass_meta_lead_identity)
   |                         <-- self-enrollment capture queue (public.prepass_self_enrollment_attribution_queue)
   |                         <-- Google click-ID lookup (public.prepass_gclid_campaign)
   v
mk.refresh_summaries()  -> materialized views (mv_person_funnel, mv_person_assign, mv_ad_unidentified, ...)
   v
public functions and views (prepass_segment_report, prepass_unidentified_ads, prepass_v2_* views)
   |                                  |
   v                                  v
Dashboard (Next.js on Vercel)     Read-only Hermes proxy (3 views) -> Mike's and Adolfo's agents
```

## Schedules (UTC) and where each runs

| Time | What | Where it runs |
|---|---|---|
| 05:40 daily | n8n "PrePass Marketo removed people (nightly)" (`FFYCkXyGwMTA4odV`): reads Marketo merges (activity type 32) and deletions for the last 3 days, looks up ad-credited people from the last 60 days by id, and removes those Marketo no longer has from `mk.person` via `mk.record_person_removals()`. Runs before the 06:30 load so that night's refresh drops them | n8n cloud |
| 05:50 daily | `gclid_sync.py`: looks up the Google campaign for new Google click IDs, stores them via the `gclid-sync` edge function | Main VPS, `claude` user crontab, log `/home/claude/gclid_sync.log` |
| 06:15 daily | `prepass-offline-conversions-refresh` (older pipeline, feeds Google offline conversions) | Supabase pg_cron |
| 06:30 daily | Marketo load (`people --since-hours 30`, activities, emails, rep touches) then `select mk.refresh_summaries()` with no timeout | Main VPS root cron, `/opt/data/mk-mirror/daily.sh` (per notes of 2026-11-23; confirm before relying on it) |
| 09:30 daily | Integrity checks: Marketo date sample, spend vs Google and Meta, closed-won tie, unmapped campaigns | Main VPS root cron, `/opt/data/mk-mirror/integrity.py`; results in `prepass_integrity_log` and `prepass_integrity_issues` |
| 10:05 daily | `prepass-meta-lead-arrival-check`: `prepass_check_meta_lead_arrival()` logs `meta_lead_arrival` and opens or resolves its issue | Supabase pg_cron |
| 10:10 daily | `prepass-marketo-removals-check`: `prepass_check_marketo_removals_ran()` opens an issue if the 05:40 removal run has not logged `ok` in 26 hours | Supabase pg_cron |
| 10:15 daily | `prepass-mirror-completeness-check`: `prepass_check_mirror_completeness()` logs `mirror_completeness` (online-enrollment wins in `public.enrollment` missing from the mirror) and opens or resolves its issue | Supabase pg_cron |
| Every 2 min | `prepass-sales-report-warm`: `prepass_sales_report_tick()` recomputes out-of-date Sales Overview results in `prepass_sales_report_cache`, for up to about a minute per run; does nothing when all are current | Supabase pg_cron |
| every 3 h | n8n workflow "PrePass Data Integrity: open issues to ClickUp" turns open issues into ClickUp tasks (list "N8N Errors", assignee Dustin) | n8n cloud |
| hourly | "Automated PrePass tracking health alert" comments on ClickUp task 86bbz5e81 (ambiguous and stale enrollment captures, click-ID mismatches) | Automation, not owned by this repo |
| Mondays, 1st of month | Weekly and monthly readouts that call `get_prepass_period_comparison` (reads v2) | n8n cloud |

`mk.refresh_summaries()` refreshes, in order: `mv_person_funnel`, `mv_person_segments`, `mv_person_phone`, `mv_person_opp`, `mv_person_pipeline`, `mv_cohort`, `mv_stage_events`, `mv_meta_lead_match`, `mv_person_assign`, `mv_ad_unidentified`, `mv_stage_nurture`. It first runs `mk.refresh_person_clickid()`. Order matters: assignment needs the lead match; the unidentified layer needs assignment.

## Systems and credentials (names only; values are never written down)

- Marketo: instance `app-ab69.marketo.com`, Munchkin `692-LGB-398`. Bulk export quota is 500 MB per day, shared by every bulk export on the instance. The loader keeps its own daily byte budget (300 MB) for backfills so other users (the client's BI team and two n8n workflows) are not starved.
- Main VPS `2.24.115.150`: root runs the mirror loader. The non-root `claude` user has Google Ads credentials (`GOOGLE_ADS_*` in `/home/claude/.claude-env`) and the sync token file `/home/claude/.gclid-sync-token`. The `claude` user cannot read `/opt/data` or `/root`.
- Google Ads: PrePass customer `3552437936` under the EIC manager account. Click data (`click_view`) is available for 90 days and one day per query.
- Supabase edge function `gclid-sync`: auth is the header `x-ingest-token` compared with the project secret `GCLID_SYNC_TOKEN`. Its only job is to hand out pending click IDs and store results.
- GTM container `GTM-5DV6FHTG` (PrePass-owned): the enrollment capture tag lives there. Access is through Dustin's own login.
- n8n cloud `eicagency.app.n8n.cloud`: "PrePass Self Enrollment Attribution Intake" (`Kx9w6zO0c1iNoLFQ`) and "Reconciler" (`ahigpHDp5Y507N6L`).
- Hermes read-only proxy on the adops server `2.24.82.171` (`/docker/hermes-prepass-readonly`), URL `https://prepass-readonly.2.24.82.171.sslip.io`. It allows GET on three views only. Each person has their own token (`READ_TOKEN_<NAME>` in the proxy's `.env`). Per-person skill: `prepass-v2-reporting` in `/docker/hermes-<name>/data/skills/`. Access to adops is through the Hostinger hPanel web console.

## Dashboard

- Pages: `/dashboard/reporting-v2` (Overview), `/smb`, `/abm`, `/fd360`, `/sales-overview`, `/reconciliation`.
- Data access: server code in `src/services/prepass-segment-report.ts` calls database functions (`prepass_segment_report`, `prepass_segment_extras`, `prepass_segment_media`, `prepass_unidentified_ads`, ...). Results are cached for 30 minutes per date range, so a database change can take up to 30 minutes to show.
- Components: `src/components/PrepassSegmentReport.tsx`, `PrepassSegmentTrend.tsx`.
- Every PrePass page calls `requireClientAccess('prepass')`.

## What the Hermes agents can see

Three views, all service-role only: `prepass_v2_segment_daily`, `prepass_v2_campaign_monthly`, `prepass_v2_data_status`. Both big views include a fourth segment value `ADS_UNIDENTIFIED` so agents' totals match the dashboard. The status view's `notes` column tells agents how to use it. To add a view, the proxy allow-list on adops must be changed (console access needed).
