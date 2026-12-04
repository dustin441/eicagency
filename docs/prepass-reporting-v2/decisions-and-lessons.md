# Decisions and lessons

Newest first inside each year. Add an entry whenever you change how v2 counts, credits or schedules.

## 2026-12

- **12-04 Sales Overview "Data Overload" fixed.** Two SQL files defined `prepass_enrollment_tracking` with different shapes; re-applying `prepass_segment_quality.sql` replaced the Sales Overview version, its panels crashed on the missing `weekly` list, and the error screen showed "Data Overload". The Sales Overview version was restored, the duplicate removed, both enrollment panels now render nothing on a partial shape, and the page's cache key moved to v2.
- **12-04 FD360 includes Compliance; judged on leads and MQLs.** All Compliance campaigns (Meta and Google, including the `[SMB]`-named November ones) are FD360 in the map. Their sales close in HubSpot, not Marketo, so the dashboard shows the segment as "FD360 + Compliance", makes cost per MQL its North Star and does not show cost per closed won. Decided by Dustin.
- **12-04 100+ fleets on the ABM page.** The ABM page replaces "N of these leads have a 100+ fleet" (which counted only ABM people) with every 100+ fleet lead in the period and where it came from (`prepass_fleet100_summary`, reading `prepass_v2_fleet100_daily`). November 2026: 89 leads, 58 from SMB Meta forms (2 reached SQL), 31 not from ads (8 SQL, 3 closed).
- **12-04 Segment follows the campaign that paid (Adolfo's V2 QA).** Removed the "100+ fleet is ABM" override. It put 2,131 people with no ad evidence into ABM (SDR, outbound, events and a 321-person October list import; in November 31 leads and 10 closed won, the "(no campaign tag)" ABM row) and moved SMB Meta leads who picked 100+ on the form into ABM while their spend stayed in SMB (227 leads in 90 days, 3 reached SQL). November ABM went from 225 leads and 82 closed won to 136 and 70; ABM cost per MQL from $52 to $90, in line with Marketo. Decided by Dustin: no ABM credit, but report 100+ fleets and their source (`prepass_v2_fleet100_daily`). Spend unchanged.
- **12-04 Meta placement UTM sources.** Campaigns tagged with Meta's placement as the source (`Facebook_Mobile_Feed`, `Instagram_Stories`, ...) were read as organic. `mk.channel` and `mk.mv_ad_unidentified` now treat them as Meta.
- **12-04 Platform names as name keys.** Intelligence LP (Meta) and the November Compliance campaigns showed 0 leads because the map held only their ids and Marketo held only their names. `mv_person_assign` now uses every platform name of a mapped campaign as a lowest-priority name key. Explicit `utm` rows were added for the Compliance names before the `[SMB]` rename and for the Google tag `prepass_compliance_2026_11` (the only Google compliance campaign live since 11-26; 2 of 2 click-ID lookups confirm). November: Intelligence LP 0 to 9 leads, Compliance 2 to 5.
- **12-04 Two Marketo tags relabeled.** `LeadAdsJ&MNewVideosRetarget&LLCbo[SMB]` and `LeadAdsByPassSMB11c` now show under their campaigns (J&M New Videos NEW FORM; 1_1c Why-Stop): 96% and 93% of tagged people carry that campaign id. The other "(Marketo tag)" rows stay separate: 30% or less of their people carry any one current campaign id, so they are older campaigns, and all their people have a Meta source (real ad people, not extra sales).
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
10. **An override must still require ad evidence.** The fleet rule ran before the "is there any ad credit" check, so it pulled non-ad people into an ad segment. Any rule that moves people between segments must apply only to people who already have credit.
11. **Mapping a campaign by id is not enough.** Landing-page campaigns pass the name, not the id, to Marketo. Platform names are now name keys automatically; custom UTM tags still need a row.
12. **Compare before you swap.** On 2026-12-04 the new `mv_person_assign` was built beside the old one and every changed person was grouped by old and new segment before the rename. Every change was expected; that is the standard for future swaps.
13. **One function name, one definition.** Before `create or replace` on a shared name, grep `supabase/` for it. Two files defining `prepass_enrollment_tracking` took Sales Overview down on 2026-12-04.
