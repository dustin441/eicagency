# Known gaps and open items

Last reviewed 2026-12-02. Remove an item when it is fixed; add the date and fix to decisions-and-lessons.md.

## Tracking and attribution

- **Most closed won has no ad credit (about 85%).** Enrollment is the biggest source (about 700 a month). Capture coverage is 44% for recent enrollments; the rest have no capture row. Per-path coverage is unknown until enough captures carry the path (view `prepass_enrollment_capture_by_path`).
- **Meta click IDs cannot be resolved to a campaign**, so they stay in "Ads, campaign not identified".
- **Google click IDs older than 90 days cannot be resolved** (Google limit).
- **200 enrollment captures match several Marketo people (duplicates).** Needs a merge in Marketo by PrePass marketing ops; each carries one person id that v2 credits, which may not be the right person.
- **76 enrollment captures were held (`attribution_history_review_required`).** V2 credits them; Marketo itself was not updated.
- **Meta Bypass slugs with no matching campaign** remain unidentified: "Bypass With Fleet Size" and similar were aliased to SMB on 2026-12-02; any new Marketo-only tag needs an alias (runbook 3). Non-Bypass tags without a match (Mobile App with fleet size, Partner, "boosted-posts") are listed in the database for review.
- **Partner campaigns** are unassigned by decision; their roughly $35K of 2025 spend is not in "All ads" spend, while their few closes count as unidentified ads.
- **"Advertisement" lead source with no other evidence** (about 34 closes a month) is not counted as ads.
- **Sales rep calls and emails** are not in Marketo; Dynamics holds them and we have no access. Rep touch counts are zero in the dashboard.
- **FD360 closed won** is understated (those leads move to HubSpot).
- **`compliance.prepass.com/register`** (self-serve compliance checkout) has no Marketo or ad tracking; visits and purchases are invisible. Ads now point at the new landing pages, so this matters less, but anyone who reaches it from the driver page's Register button is lost.
- **Marketo "Lead Source Detail" shows "organic" for paid FD360 landing page leads** (set by the "Add Source FD 360 Prospect Form" campaign). Our reports use the UTM tags and click IDs, not this field.
- **Marketo test leads exist** (company "ZZ TEST EIC Tracking DO NOT CONTACT"; ids 2251654 and 2269173).

## Platform and data

- **Eleven old 2024 records closed on 2026-11-16** in Marketo; reason unknown.
- **About 33% of ad-credited people have an MQL date before they were created**, a Marketo quirk that shifts monthly cohort counts slightly.
- **The Marketo smart list "Reporting v2 | Full Marketo Snapshot" (about 641,000 people) does not open in the browser**, and the mirror holds about 305,000 people (created 2024 or later). The all-time count in Marketo for 2025 onward has not been compared to the mirror.
- **Spend history for 2025 includes about $35K Partner spend that no segment shows.**
- **Superseded materialized views are still in the database** and can be dropped by Dustin: `mk.mv_person_assign_prev`, `mk.mv_ad_unidentified_prev`, `mk.mv_ad_unidentified_old`.

## Operations and security

- **Rotate the exposed Supabase service key** (pasted in chat on 2026-11-30) and the VPS root password (stored in an old text note).
- **Hermes skill text on the adops server still describes three segments**; the status view's notes explain `ADS_UNIDENTIFIED`, but the skill should be updated through the hPanel console.
- **Hermes for Carolina, Gabriela and Adriel is not wired to v2.**
- **The nightly Marketo load and refresh run from a root cron job on the main VPS** that cannot be audited from the repo. Treat `mk.refresh_log` as the proof it ran.
- **n8n intake only blanks the text `null`**; the database trigger strips the other placeholders. Adding the same rule in n8n is optional.
- **ClickUp clean-ups:** tasks 86bd75aqy, 86bd79bx0, 86bd672dm, test task 86bd6nf8q; unused edge functions `prepass-v2-import` and `prepass-v2-synthetic-stream`; n8n workflow "TEMP Hermes PrePass report - DELETE".
- **Adops Hostinger plan expires 2026-12-13.**
