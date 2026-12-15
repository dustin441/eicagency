# Known gaps and open items

Last reviewed 2026-12-15. Remove an item when it is fixed; add the date and fix to decisions-and-lessons.md.

## Tracking and attribution

- **Backfilled Meta leads count on Dec 7 (decision open, Dustin).** The Nov 27 to Dec 7 connector outage is fixed and the missed form fills were loaded (decisions-and-lessons 12-07). The 244 new people count as leads on Dec 7, their Marketo created date, although about 30% filled the form in November. Proposed: date a Meta form lead by its form time (`prepass_meta_lead_identity.lead_created_at`) when that is earlier than the Marketo created date; normal leads would not move. Until decided, Nov 27 to Dec 6 reads low and Dec 7 high for SMB and Meta; the readouts carry this as approved context (`2026-11-meta-lead-form-connector-outage`).
- **16 backfilled people were skipped** because Marketo holds two records with their email (REST error 1007). PrePass marketing ops should merge them; their row numbers are in n8n execution 243091 of the archived workflow `1D6Ks8LOJ1L9FtZC`.
- **EIC's Marketo campaign "Add to Marketing Disqualified"** (Zapier Lists for EIC → Meta Qualification Status) flags any new Facebook person not synced to Dynamics within an hour. It flagged the backfilled people because routing ran an hour after they were created. The Meta conversions queue does not read that list (it sends Lead, MQL, SQL and Won only); remove them from "Meta Marketing Disqualified Static" if anything else uses it.
- **Credit under a merged-away record's id is not moved to the surviving record.** Since 2026-12-10, people Marketo merges away are removed nightly (runbook 16). When the ad credit came from a side table keyed by the losing id (an enrollment capture or a Meta lead identity), the surviving person counts with no ad credit: 11 of the 680 records removed on 2026-12-10. Fix if it grows: re-point those rows with `mk.person_removed.merged_into`.
- **Existing people who answer a new campaign are not new leads.** A lead is a new Marketo person, so form fills by people already in Marketo count only through later MQL, SQL or closed-won dates (Intelligence LP to 2026-12-09: 13 new leads, while 7 more people carrying its tag were already in Marketo; Compliance in December to the 9th: 5 such people). When such a person has no original campaign tag, v2 falls back to the current tag, so a few zero-spend rows appear for a new campaign in the month the person first signed up (for example a Compliance lead in August 2024). Totals for the current months are unaffected.
- **The hourly "tracking health alert" posts a comment on the parent QA task (86bbz5e81) every hour** with almost the same numbers. The readouts now skip those comments; the alert itself still needs moving to a daily post or to the N8N Errors list.
- **Leads include list imports.** Monthly prospect lists (External Referral or blank lead source, 2,000 to 8,500 a month) count as leads on the Sales Overview. Whether they should is for PrePass to decide; the Leads card shows the import count.
- **Year over year is not like for like on ad credit.** Calls (from Aug 2026), enrollment capture, the Meta form match and Google click-ID lookups have no 2025 equivalent. In the 60 days to 2026-12-14 they credited 294 of 744 segment wins. For year over year, compare total Marketo wins (3,290 to 4,594 for those dates) or ad credit by campaign tag only (162 to 450), and say which.
- **Most closed won has no ad credit (about 85%).** Enrollment is the biggest source (about 700 a month). Capture coverage is 44% for recent enrollments; the rest have no capture row. Per-path coverage is unknown until enough captures carry the path (view `prepass_enrollment_capture_by_path`).
- **Meta click IDs cannot be resolved to a campaign**, so they stay in "Ads, campaign not identified".
- **Google click IDs older than 90 days cannot be resolved** (Google limit).
- **200 enrollment captures match several Marketo people (duplicates).** Needs a merge in Marketo by PrePass marketing ops; each carries one person id that v2 credits, which may not be the right person.
- **76 enrollment captures were held (`attribution_history_review_required`).** V2 credits them; Marketo itself was not updated.
- **Meta Bypass slugs with no matching campaign** remain unidentified: "Bypass With Fleet Size" and similar were aliased to SMB on 2026-12-02; any new Marketo-only tag needs an alias (runbook 3). Non-Bypass tags without a match (Mobile App with fleet size, Partner, "boosted-posts") are listed in the database for review.
- **Partner campaigns** are unassigned by decision; their roughly $35K of 2025 spend is not in "All ads" spend, while their few closes count as unidentified ads.
- **"Advertisement" lead source with no other evidence** (about 34 closes a month) is not counted as ads.
- **Sales rep calls and emails** are not in Marketo; Dynamics holds them and we have no access. Rep touch counts are zero in the dashboard.
- **FD360 + Compliance closed won is not tracked in Marketo** (sales close in HubSpot; Dustin 2026-12-04). Being confirmed with PrePass for the new Compliance landing page: its Marketo form routes to the Compliance team in Dynamics, not HubSpot (Adolfo, 2026-12-09), and one Compliance lead closed won through a Dynamics opportunity on 2026-12-02. The dashboard judges these campaigns on leads, MQLs and lead quality: the FD360 + Compliance page makes cost per MQL the North Star and shows no cost per closed won, and the Overview shows "HubSpot" in that column. Marketo still records a few closes for these people (4 in November 2026); they stay in the counts but are not a measure of the campaigns.
- **Meta counts more Intelligence LP leads than Marketo has people** (61 versus about 14 in November 2026). Meta counts pixel lead events on the landing page; only people who reach a Marketo form become leads in v2.
- **The UTM source on some Meta campaigns is the placement** (`Facebook_Mobile_Feed`, `Instagram_Stories`). v2 reads these correctly since 2026-12-04, but the ad templates should use `utm_source=facebook` and put the placement in `utm_content`.
- **`BypassPmax` is a shared UTM tag** used by several Google P.Max campaigns over time (about 190 people with no other credit). It cannot be mapped to one campaign; people with a click ID resolve through the Google click-ID tier.
- **Closed won with no SQL date in Marketo** is about 10% of ad-credited closes (last 30 days to 2026-12-04: 26 of 266 SMB, 9 of 70 ABM). v2 reports Marketo as is; the "closed won not larger than SQL (about 1%)" rule in qa-and-health.md is too tight.
- **`compliance.prepass.com/register`** (self-serve compliance checkout) has no Marketo or ad tracking; visits and purchases are invisible. Ads now point at the new landing pages, so this matters less, but anyone who reaches it from the driver page's Register button is lost.
- **Marketo "Lead Source Detail" shows "organic" for paid FD360 landing page leads** (set by the "Add Source FD 360 Prospect Form" campaign). Our reports use the UTM tags and click IDs, not this field.
- **Marketo test leads exist** (company "ZZ TEST EIC Tracking DO NOT CONTACT"; ids 2251654 and 2269173).

## Platform and data

- **Eleven old 2024 records closed on 2026-11-16** in Marketo; reason unknown.
- **About 33% of ad-credited people have an MQL date before they were created**, a Marketo quirk that shifts monthly cohort counts slightly.
- **The Marketo smart list "Reporting v2 | Full Marketo Snapshot" (about 641,000 people) does not open in the browser**, and the mirror holds about 305,000 people (created 2024 or later). The all-time count in Marketo for 2025 onward has not been compared to the mirror.
- **Spend history for 2025 includes about $35K Partner spend that no segment shows.**
- **`meta_spend_vs_api` can open an issue for one day after a late Meta adjustment.** The check runs at 09:30 UTC; the Meta pull that finalizes the previous days runs at 12:20 UTC. On 2026-12-15 it flagged Dec 13 ($75, 3%), which matched Meta after the next pull. Fix: run the check after 12:20 UTC or skip the two newest days (VPS `integrity.py`).
- **`budgets` has one row per segment and no month**, so changing next month's budget overwrites this month's. December 2026: SMB $115K and ABM $10K (Mike on the 12-04 client call), FD360/Compliance $15K (Dustin 12-04; Nikki said on the same call she thought Compliance was meant to be $12K, to confirm). The `meta_spent` and `google_spent` columns are stale and nothing in v2 reads them.
- **`prepass_v2_fleet100_daily` is not exposed through the Hermes proxy** (only the three views in agent-brief.md are). The ABM page shows it.
- **New campaigns named with a prefix (`ABM | ...`) instead of a bracket tag (`[ABM]`) are not auto-mapped.** `ABM | PrePass | MOF | AI Toll Insights Webinar | Traffic` was mapped by hand on 2026-12-04.

## Operations and security

- **Rotate the exposed Supabase service key** (pasted in chat on 2026-11-30) and the VPS root password (stored in an old text note).
- **Hermes skill text on the adops server still describes three segments**; the status view's notes explain `ADS_UNIDENTIFIED`, but the skill should be updated through the hPanel console.
- **Hermes for Carolina, Gabriela and Adriel is not wired to v2.**
- **The nightly Marketo load and refresh run from a root cron job on the main VPS** that cannot be audited from the repo. Treat `mk.refresh_log` as the proof it ran.
- **n8n intake only blanks the text `null`**; the database trigger strips the other placeholders. Adding the same rule in n8n is optional.
- **ClickUp clean-ups:** tasks 86bd75aqy, 86bd79bx0, 86bd672dm, test task 86bd6nf8q; unused edge functions `prepass-v2-import` and `prepass-v2-synthetic-stream`; n8n workflow "TEMP Hermes PrePass report - DELETE".
- **Adops Hostinger plan expires 2026-12-13.**
