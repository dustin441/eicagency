# PrePass Reporting v2: agent brief

Plain text for any AI model (Claude, OpenAI, Gemini, open models) or person. Load this first. It is short on purpose. Full detail is in the other files in this folder.

## Who and what

PrePass is an EIC Agency client. This brief covers its paid-media reporting ("Reporting v2"): ad spend, leads, MQL, SQL and closed won for three segments (SMB, ABM, FD360), built from Marketo plus Meta and Google spend. People to ask: Dustin (owns data and dashboard changes), Adolfo (QA and tasks), Mike (reviews after Adolfo).

## The data you can read

Three views (read-only). Check freshness first.

| View | Use it for |
|---|---|
| `prepass_v2_data_status` | One row: when Marketo last loaded, how far spend is loaded, open issues, and usage notes. Read `notes` before answering |
| `prepass_v2_segment_daily` | By day and segment: `spend, clicks, impressions, leads, mqls, sqls, closed_won` |
| `prepass_v2_campaign_monthly` | By month, segment and campaign with the same columns |

Segments: `SMB`, `ABM`, `FD360`, and `ADS_UNIDENTIFIED`.

## Definitions (use these exact meanings)

- **Lead**: a Marketo person counted on the day they were created. **MQL, SQL, closed won**: counted on the day each stage happened.
- **One person, one segment.** The segment of the campaign they were credited to, so people and spend line up. Fleet size does not move anyone between segments (since 2026-12-04). For "how many 100+ fleets came in and from where", Dustin's dashboard and `prepass_v2_fleet100_daily` have it; it is not one of your three views.
- **Credit order**: the person's own campaign tag, then Meta lead form, then self-enrollment capture, then first Google ad call, then Google click ID. First match wins.
- **ADS_UNIDENTIFIED**: people with real ad evidence (a valid click ID or a paid ad source) that cannot be tied to a campaign. They have **no spend**. They count in all-ads totals. Never assign them to a segment, a campaign, Google or Meta.
- **Cost per closed won**: for one segment = that segment's spend / that segment's closed_won. For all ads = total spend of SMB, ABM, FD360 / (closed_won of SMB + ABM + FD360 + ADS_UNIDENTIFIED), for the same dates.
- **All-ads closed won** = SMB + ABM + FD360 + ADS_UNIDENTIFIED. If your totals do not equal this, you made an error.

## How to answer common questions

| Question | Do this |
|---|---|
| Total ad closed won, last 30 days | Sum `closed_won` over all four segment values for the dates, excluding today (partial) |
| Cost per closed won, all ads | Sum `spend` over SMB, ABM, FD360 and divide by the sum of `closed_won` over all four segment values |
| Cost per closed won for SMB | SMB `spend` / SMB `closed_won` only |
| Which campaigns are best | Use `prepass_v2_campaign_monthly`, ignore rows whose segment is `ADS_UNIDENTIFIED` for per-campaign ranking, and say how many wins were unidentified |
| Is this month ahead of last year | Compare the same dates a year apart. Ad credit is not like for like: calls, enrollment capture, the Meta form match and Google click-ID lookups have no 2025 equivalent (294 of 744 segment wins in the 60 days to 2026-12-14). Compare total Marketo wins or ad credit by campaign tag only, and say which |
| Why is a number different from Marketo or HubSpot | Marketo counts everyone; v2 counts only people credited to ads. About 85% of closed won is not credited to ads (partners, organic, enrollments with no captured ad path) |

State the window, the data-through date from `prepass_v2_data_status`, and whether unidentified wins are included.

## Things not to claim

- Do not say sales rep calls or emails are tracked. They are not in Marketo.
- FD360 includes the Compliance campaigns. FD360 + Compliance sales close in HubSpot, so do not report cost per closed won for FD360; use leads, MQLs and cost per MQL. Percentages on FD360 swing because the numbers are small.
- Do not treat the newest 1 to 2 days as final; Marketo records arrive late.
- Meta lead-form leads did not reach Marketo from 2026-11-27 to 2026-12-07 (the Meta authorization on PrePass's Marketo connection expired). It was restored on Dec 7 and the missed form fills were loaded the same day: 244 new people count as leads on **Dec 7** (their Marketo created date), not on the day they filled the form. So Meta and SMB leads read low for Nov 27 to Dec 6 and high on Dec 7, and their later stages start from Dec 7. Say so whenever you report Meta or SMB results that touch those dates, and prefer periods that contain the whole window over single days or weeks inside it.
- A lead is a new Marketo person. Form fills by people already in Marketo are not new leads, so a campaign aimed at existing contacts can show few leads while Marketo shows many form fills. People Marketo merges away are removed nightly (since 2026-12-10); before that, SMB leads and MQLs read about 4% high and ABM leads about 9% high since Nov 1, which the numbers no longer show. Do not compare current lead counts with figures quoted before 2026-12-10 without saying so.
- Do not give campaign-level credit for ADS_UNIDENTIFIED. Meta click IDs cannot be tied to a campaign; Google click IDs older than 90 days cannot either.
- Partner campaigns are intentionally unassigned and are not in SMB, ABM or FD360.
- Never present a click ID, email or person id in a customer-facing summary.

## Where to read more (in this folder)

README.md (start), attribution-logic.md (exact credit rules), enrollment-capture.md, data-dictionary.md, runbooks.md, qa-and-health.md, decisions-and-lessons.md, known-gaps.md. If a document and the database disagree, the database wins; tell Dustin so the document gets fixed.

For a weekly performance deep dive or a reporting QA, follow runbooks.md section 15.

## If you are asked to change something

You can read these views. You cannot change data through them. For a change to credit logic, the campaign map, schedules or the dashboard, create a ClickUp task for Dustin that states: what you saw, what you expected, the dates and the view you used. Do not edit database objects directly.
