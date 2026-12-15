# Weekly deep dive playbook

How the weekly PrePass performance deep dive is run, by Dustin or by a Claude chat in the "PrePass" project (runbooks.md section 15). The goal: find the changes that will most improve the North Star for each business line, and turn them into concrete actions for Adolfo (ad manager). Read agent-brief.md and known-gaps.md first.

## North Star and goals

| Business line | North Star | Also watch | Goal |
|---|---|---|---|
| SMB | Cost per closed won | Cost per MQL | Cost per MQL $65 |
| ABM | Cost per closed won | 100+ fleet leads and SQLs (landing large fleets is the point of ABM) | Cost per MQL $200 |
| FD360 + Compliance | Cost per MQL | Lead quality (share not disqualified) | Cost per MQL $125 |

FD360 + Compliance sales do not close in Marketo, so never judge them on cost per closed won (known-gaps.md). Monthly budgets in December 2026: SMB $115K, ABM $10K, Compliance $15K. Confirm each month in the ClickUp task "Budget Pacing" (86b12yphq).

## Start of every chat (gate)

1. `select * from public.prepass_v2_data_status;` and the last 2 days of `public.prepass_integrity_log`. If the Marketo load is over a day old or an issue is open, say so first and whether it affects the analysis.
2. Apply the approved notes in `public.client_reporting_context` (client_key `prepass`, status `approved`).
3. Read last week's update to Adolfo and his replies: ClickUp "Review Overall Performance To Guide Ad Manager" (86b0xftjb) and "Budget Pacing" (86b12yphq). List what was changed last week, to judge whether it worked.
4. Read the newest row in `public.prepass_weekly_readout` (written Mondays 9:30 AM Arizona).

## Warehouse (the numbers of record)

- Segment and campaign results: `prepass_v2_segment_daily` (by day), `prepass_v2_campaign_monthly` (by campaign), and `prepass_segment_report(segment, start, end)` (campaign detail, credit tiers, Meta form match). Never `master_marketing_performance` (v1).
- Ad, ad set and creative detail: `meta_ads_creatives`, `meta_adset`, `google_search_ads_creatives`, `google_pmax_creatives`, `google_display_creatives`, `google_geo_state`, `call_google`, `prepass_creative_ai_insights`.
- Each person counts once, in the segment of the campaign that paid. ADS_UNIDENTIFIED counts in all-ads totals only. Google wins include call matching, so Google vs Meta cost per win is directional.
- Wins lag. Judge cost per closed won on 30 and 60 days; judge leading signals (cost per lead, cost per MQL, MQL-to-SQL rate, CTR, CPM) on 7 and 14 days. Do not call a campaign a winner or loser on fewer than 10 wins or 30 leads; say "too early".
- Year over year is not like for like on ad credit: compare total Marketo wins, or ad credit by campaign tag only, and say which.
- Compare full weeks. Known one-off effects (for example the Dec 7 Meta backfill, Thanksgiving) are in the approved notes and known-gaps.md.

## Ad platforms (read only)

Open them in Dustin's Chrome with his sign-ins; never sign him out. Find accounts by ID, not by name.

- Meta Ads Manager: account `act_835557911720709`.
- Google Ads: customer `355-243-7936` under the EIC manager account.

Never change anything in Meta, Google, Marketo, the campaign map or the database: no budget edits, pauses, new campaigns or accepted recommendations. Only look, and recommend. Use the platforms to explain why the warehouse numbers moved; use the warehouse for results.

What to check:

- **Meta:** frequency and CPM trend by campaign and ad set; learning or learning-limited status; ad fatigue (CTR falling over 14 days); placement and audience breakdowns; the optimization event each campaign uses (a general lead event can count Bypass sign-ups on a Compliance campaign); rejected ads.
- **Google:** search terms (spend on irrelevant or consumer toll and E-ZPass queries means negatives); impression share lost to budget vs to rank on the best cost-per-win campaigns (room to scale); P.Max asset groups and asset performance labels; the conversion goal each campaign optimizes for; disapproved ads; geo and device.

## How to find opportunities

For each business line:

1. **Scorecard.** North Star this week vs last week, the 4-week average and the goal; month-to-date pacing.
2. **Decompose the change.** Spend, cost per lead, lead-to-MQL, MQL-to-SQL, SQL-to-won. Name the campaigns that drove it.
3. **Rank** campaigns, ad sets and ads by the North Star, with the volume thresholds above. Find where the next dollar works hardest:
   - the best performers that are limited by budget
   - the worst performers still taking budget
   - spend with no leads
   - cheap leads that never reach SQL
4. **Check the platforms** for the cause and for quick fixes: negatives, fatigued creative, saturated audiences, the wrong optimization event, disapprovals.
5. **Size each opportunity.** Evidence, size ($ or wins at stake per month), confidence, the exact action (campaign or ad set, change, amount), the expected effect on the North Star, and the date to check it.

Guardrails for recommendations: budget steps of 20% or less on Meta (to avoid re-entering learning) and 15 to 20% on Google; stay inside the monthly budgets; move budget between campaigns before adding net new.

## Output

1. The top 3 to 5 findings, one line each, North Star first.
2. Last week's changes: worked, didn't, or too early.
3. Opportunities ranked by impact, grouped Do now / Test / Watch.
4. A draft ClickUp comment for Adolfo: what happened, 3 to 5 actions (campaign, change, why, expected effect, check date), what to watch. Show it to Dustin; post only when he says so.
5. Anything that looks like a data or tracking problem rather than performance.

Plain language, Arizona time. No emails, names or person ids in anything meant for Adolfo or PrePass.
