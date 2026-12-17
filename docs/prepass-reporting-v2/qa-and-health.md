# QA and health

## Nightly checks (`prepass_integrity_log`)

| Check | Passes when |
|---|---|
| `marketo_mirror_ran` | The last Marketo load finished OK |
| `marketo_new_people` | The newest person is from today |
| `summaries_current` | The materialized views were refreshed after the load (auto-fixed if stale) |
| `meta_spend_fresh`, `google_spend_fresh` | Spend is loaded through yesterday or the day before |
| `spend_mapped_to_segments` | Campaigns with spend are all mapped (log only) |
| `unmapped_campaigns` | No new campaign with spend over $25 lacks a map row (new `[SMB]` or `[ABM]` ones are auto-mapped; unclear ones open a task) |
| `google_spend_vs_api`, `meta_spend_vs_api` | Seven days of warehouse spend match Google Ads and Meta within 2% or $25 per day |
| `closed_won_tie` | Closed won in the last 30 days in the report matches the raw Marketo mirror |
| `marketo_sample` | About 200 random people match Marketo on MQL, SQL and closed won dates |
| `meta_lead_arrival` | At least 80% of Meta lead-form leads 1 to 5 days old are found in Marketo (normally about 97%). Runs from Supabase pg_cron at 10:05 UTC, not the VPS job. Added 2026-12-07 after the connector stopped on 2026-11-27 |
| `enrollment_capture_queue` | Share of captures 3 to 14 days old that reached a Marketo person (a warning, not a failure; about 66% on 2026-12-02) |
| `mirror_completeness` | Online-enrollment wins of the last 35 days in `public.enrollment` (an independent Marketo copy) whose Marketo id is neither in `mk.person` nor in `mk.person_removed`. `issue` (and an open issue) if any was created in 2025 or later, `warn` if only older people are missing (known gap until the pre-2025 backfill). Runs from pg_cron at 10:15 UTC (`prepass_check_mirror_completeness()`). Added 2026-12-16 |
| `marketo_removals` | Logged by n8n "PrePass Marketo removed people (nightly)" at 05:40 UTC: how many people Marketo merged away or deleted were removed from the mirror. Status `issue` (and an open issue) when more are waiting than the safety limit of 1,000; nothing is removed then. A pg_cron check at 10:10 UTC (`prepass_check_marketo_removals_ran()`) opens an issue if no `ok` run was logged in 26 hours. Added 2026-12-10 |

Open issues become ClickUp tasks (list "N8N Errors"). Anything merely stale or stuck is fixed silently; anything that would change data or schema needs a decision.

## Invariants every report must satisfy

1. All-ads closed won = SMB + ABM + FD360 + `ADS_UNIDENTIFIED` (same dates), in the dashboard Overview, `prepass_v2_ads_overall_daily` and the Hermes views.
2. No person is both credited to a segment and in `mk.mv_ad_unidentified`.
3. No duplicate person ids in `mv_person_assign` or `mv_ad_unidentified`.
4. Segment totals in `prepass_v2_campaign_monthly` equal `prepass_v2_segment_daily` for the same months (leads, MQL, SQL, closed won).
5. `closed_won` is never larger than SQL for a person group unless Marketo itself has a closed-won without an SQL (this happens for about 1% of ad-credited people).
6. A cohort count is never larger than leads in the same window.
7. Numbers on the same day do not change much between two loads; the newest one or two days can still shift because Marketo records arrive late.

## Known, not bugs

- About 85% of closed won is not credited to any ad segment (partners, organic, enrollments without a captured ad path).
- Many people have an MQL date a day or more before their created date (about 33% of ad-credited people; median about one day). That is how Marketo stamps them.
- About 1% of ad-credited people have an SQL without an MQL, or a closed won without an SQL.
- FD360 is small; percentages swing.
- Eleven old records (created 2024-08) show a closed won on 2026-11-16 in Marketo. They are real Marketo values; the reason is not known.
- Marketo test leads (company "ZZ TEST EIC Tracking DO NOT CONTACT") exist. They never carry paid segment credit worth reporting but should be deleted when no longer needed.

## Manual QA checklist (from ClickUp task 86bd6waeq, plus what we added)

1. Pick five campaigns per segment; trace about ten people each to Marketo and confirm lead date, MQL, SQL and closed-won dates (runbook 10).
2. Campaign names match what is running in Meta and Google.
3. Spend by campaign matches each platform's own reporting.
4. Campaign rows add up to segment totals; segments add up to the Overview "All ads".
5. Cost per lead, MQL, SQL and win agree with spend and counts.
6. Budget pacing against the monthly budget.
7. Check for a cohort larger than leads, closed won larger than SQL, a person in two segments, a campaign with spend but no segment, leads but no spend.
8. Check the "ADS_UNIDENTIFIED" row in the Hermes views equals the Overview's "Ads, campaign not identified".
9. Test date ranges: last 30 days, this month, one closed past month.

## How a click ID was verified (2026-12-02)

Five people with click IDs in the mirror were opened in Marketo by lead id and compared: GCLID or FBCLID present, utm fields, lead source, Date MQL, Date SQL, Date Closed Won all matched. A sixth person whose "click ID" was the text `null` in the mirror had empty GCLID and FBCLID in Marketo, which exposed the placeholder problem now handled by `mk.valid_clickid()`.
