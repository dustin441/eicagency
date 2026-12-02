# Decisions and lessons

Newest first inside each year. Add an entry whenever you change how v2 counts, credits or schedules.

## 2026-12

- **12-02 Google click-ID credit tier.** Google click IDs resolve to campaigns through Google Ads `click_view`; the nightly job stores them and `mv_person_assign` credits people as the lowest tier. 127 people credited on the first run. Built without drops (new view, re-point, rename).
- **12-02 Enrollment capture path.** The capture id now ends with the path (`-bypass`, `-tolls`, `-plus`). Chosen over a new database column because it needs no n8n or table change and the id is opaque downstream. Published as GTM container v60.
- **12-02 Product lines.** Mobile App (includes Mobile Alerts), GPS Toll Verification (includes "Toll Verification"), Plus, Tolls and Bypass are all SMB and show as separate products. Partner stays Unassigned. Decided by Dustin; Mobile Alerts placement is based on PrePass's own pages saying alerts are an app feature.
- **12-02 Unidentified ads.** Any ad evidence (valid click ID, paid UTM source) is counted in the ad total even when it cannot be tied to a campaign. It is shown separately and never assigned to a segment or to Google or Meta rows. "Advertisement" as the only evidence is not counted (it is a default label) but is shown as a note. Mixed Google plus Meta evidence is in the total only.
- **12-02 Aliases.** Marketo campaign tags that differ from the ad platform name are mapped to the certain segment (Meta Bypass campaigns are SMB). Credited closes in 2025 Q3 went from 125 to about 536.
- **12-02 Hermes views.** The two Hermes views keep their names and add `ADS_UNIDENTIFIED` rows so agents' totals match the dashboard. The base logic moved to `_base` views.

## 2026-11

- **11-30 Hermes proxy.** Team Hermes could not see PrePass data because the existing proxy pointed at the "EIC Clients" project. A second read-only proxy exposes three views; Mike and Adolfo are wired.
- **11-30 Reporting v2 went live** on analytics.eic.agency (SMB, ABM, FD360, Sales Overview).
- **11-24 Integrity agent.** A nightly job checks spend against Google and Meta, a sample of people against Marketo, the closed-won tie and unmapped campaigns; stale things are fixed silently, decisions become ClickUp tasks.
- **11-24 Marketo quota.** The v2 back-fill used the whole shared 500 MB per day and starved two n8n workflows, which froze the old `master_marketing_performance` table (2026-11-16). Fixed with a 300 MB daily budget for back-fills.
- **11-23 Enrollment capture live.** The new enrollment site (`enrollment.prepass.com`) was missing from the capture because the intake rejected its origin and the old tag only fired on the old site. A new GTM tag and an intake change fixed it. One capture was lost to "Origin not allowed" before the change.
- **11-23 Capture credit.** The enrollment queue held real paid data that v2 ignored; added as a credit tier (tag, then Meta lead form, then enrollment capture, then call).
- **11-21 Meta lead credit.** Meta lead identities matched by id or email hash rather than exact email plus phone; match rose from about 40% to about 93%.
- **11-20 One person, one segment.** Fleet of 100+ vehicles is ABM; otherwise the segment of the credited campaign. Campaign map seeded from name tags. Call credit added (Google ad phone calls from 2026-08).
- **11-18 Mirror built.** Marketo to Supabase `mk` schema, full back-fill from 2025-01, then a daily incremental load. The earlier full-snapshot design (`prepass_marketo_mirror_*`) was abandoned and its tables dropped on 2026-11-23.

## Lessons (mistakes not to repeat)

1. **Placeholder click IDs.** The literal text `null` was counted as a click ID and produced 11 bogus "Mixed" closes. Always validate (`mk.valid_clickid`).
2. **Default tags are not campaigns.** Aliasing `new_authorty` credited 136,000 people to SMB for a few minutes. Count people and the ad-source share first (runbook 3).
3. **Apply the view before the function that reads it.** On 2026-11-23 a report function was applied before its materialized view and v2 briefly errored.
4. **Do not retype long SQL.** Transform `pg_get_viewdef` output and execute it; assert that each replacement applied.
5. **`DROP` is blocked in our tooling.** Plan swaps by rename and ask Dustin to drop leftovers.
6. **Read the history, do not guess.** Past sessions were lost to context compaction. This folder exists so they are not.
7. **Click IDs in Marketo can be wrong in the mirror.** The mirror stores some empty values as the text `null`; Marketo shows them empty. Verify against Marketo when a number looks too good.
8. **Verify before claiming.** A 'null' placeholder check that only looked at recent people missed the old records. Test across the whole date range.
9. **Test the live system with the live tag blocked or mocked.** A test of new GTM code once read the old live tag's output.
