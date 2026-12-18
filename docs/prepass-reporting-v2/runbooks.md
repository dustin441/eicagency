# Runbooks

All SQL runs in the Supabase project `hdaftbqteexugqakgdbx`. The SQL tool stops at about 2 minutes; the database client in our tooling blocks every `DROP` and `TRUNCATE`. Run drops yourself in the Supabase SQL editor.

## 1. Confirm last night's run was healthy

```sql
select id, status, started_at, finished_at, detail from mk.refresh_log order by id desc limit 3;      -- status 'ok'
select * from prepass_v2_data_status;                                                                  -- newest person today, spend through yesterday, 0 open issues
select check_name, status, detail from prepass_integrity_log order by run_at desc limit 15;
```

The Google click-ID job: `ssh claude@2.24.115.150 tail /home/claude/gclid_sync.log` (it prints "pending", "matched", "stored").

## 2. Add or change a campaign map row

```sql
insert into prepass_campaign_map (platform, match_key, label, segment, status, note, product)
values ('google', '1234567890', 'P.Max | Example [SMB]', 'SMB', 'approved', 'added YYYY-MM-DD: reason', 'Bypass');
-- then
refresh materialized view concurrently mk.mv_person_assign;
refresh materialized view concurrently mk.mv_ad_unidentified;
```

New Meta and Google campaigns that include `[SMB]`, `[ABM]`, `[FD360]` or "compliance" in their name are mapped automatically by the nightly integrity job. Anything unclear opens a ClickUp task. The dashboard caches results for 30 minutes.

Once a campaign id is mapped, every name that campaign has had in `meta_campaigns` / `google_campaigns` also matches Marketo records that carry the name (since 2026-12-04), so renames are covered. A custom UTM tag that is not the campaign name (for example `prepass_compliance_2026_11`) still needs a `utm` row: check with runbook 3 that the tag belongs to one campaign only.

## 3. Add an alias (Marketo records a different name from the ad platform)

1. Find the Marketo slug and who carries it. Both numbers must make sense before you proceed:

```sql
select count(*) people,
       count(*) filter (where lower(coalesce(utm_source,'')) in ('facebook','fb','meta','instagram','google','bing')) with_ad_source
from mk.person
where regexp_replace(lower(utm_campaign),'[^a-z0-9]','','g') = '<slug>';
```

2. If only a small share has an ad source, STOP. It is a default or system tag (`new_authorty` is on 136,000 people and almost none have an ad source; it was mapped by mistake once and reversed).
3. Insert a `utm` row with the slug as `match_key`, the segment you are certain of, `note` starting `alias YYYY-MM-DD`, and a product if known.
4. Refresh `mk.mv_person_assign` then `mk.mv_ad_unidentified`. Check credited closes by quarter before and after; the change should match the count in step 1.
5. To undo: `update prepass_campaign_map set status='rejected', note=... where platform='utm' and match_key='<slug>'`, then refresh both views.

## 4. Change a materialized view that other objects depend on (no DROP)

Used on 2026-12-02 to add the Google click-ID credit tier.

1. List dependents: `select distinct c.oid::regclass, c.relkind from pg_depend d join pg_rewrite r on r.oid=d.objid join pg_class c on c.oid=r.ev_class where d.refobjid='mk.mv_person_assign'::regclass and c.oid<>d.refobjid;` Functions that refer to the view by name need nothing.
2. Create `mk.mv_person_assign_next` (edit the existing definition from `pg_get_viewdef`). Add a unique index (needed for `refresh ... concurrently`). Revoke from anon and authenticated; grant select to service_role.
3. Compare old and new: same row count; only the intended people differ.
4. Re-point dependent views with `create or replace view ... as <same text with mk.mv_person_assign_next AS mv_person_assign>` (the alias keeps column references working).
5. Rename in one transaction: old to `_prev` (and its indexes), `_next` to the real name (and its indexes). Do the same for any dependent materialized view (for example `mv_ad_unidentified`).
6. Verify totals tie and `refresh materialized view concurrently` works. Drop the `_prev` copies later, yourself.

## 5. Refresh manually

Order: `mv_person_funnel`, `mv_person_segments`, `mv_person_phone`, `mv_person_opp`, `mv_person_pipeline`, `mv_cohort`, `mv_stage_events`, `mv_meta_lead_match`, `mv_person_assign`, `mv_ad_unidentified`, `mv_stage_nurture`. Full `select mk.refresh_summaries();` takes longer than the SQL tool allows: run it with psql on the VPS (no timeout) or refresh the ones you changed individually. Apply a new materialized view before any function or view that reads it.

## 6. Add a product line

Set `product` on the matching `prepass_campaign_map` rows (label pattern), and move the rows' `segment` if they were Unassigned. The SMB product table (`prepass_segment_media`) reads this column for spend (by campaign id) and for people (by label); the ad platform's own `Product` column is the fallback. Alias rows need `product` set explicitly because they have no spend rows.

## 7. Give a team member's Hermes access to v2 data

1. Add `READ_TOKEN_<NAME>` to `/docker/hermes-prepass-readonly/.env` on the adops server (Hostinger hPanel console) and restart the proxy.
2. Copy the skill folder `prepass-v2-reporting` to `/docker/hermes-<name>/data/skills/`.
3. Add `EIC_PREPASS_API_URL` and `EIC_PREPASS_API_TOKEN` to `/docker/hermes-<name>/.env`, then `docker compose up -d --force-recreate`.
4. Ask the agent for "total ad closed won, last 30 days". It must match the Overview page's "All ads".

Not wired yet: Carolina, Gabriela, Adriel.

## 8. Totals do not tie: where to look

1. `select segment, sum(closed_won) from prepass_v2_segment_daily where day >= current_date-30 group by 1;` The sum of all four segment values must equal `prepass_v2_ads_overall_daily` (`identified + unidentified`).
2. Is a segment-null person also in `mk.mv_ad_unidentified`? Overlap with credited people must be 0: `select count(*) from mk.mv_ad_unidentified u join mk.mv_person_assign a using(id) where a.segment is not null;`
3. Did an alias or map change just happen? Look at `prepass_campaign_map` rows with `updated_at` today.
4. Did a refresh partly fail? Check `mk.refresh_log`.

## 9. Enrollment capture by path

```sql
select path, sum(captures) captures, sum(matched_to_marketo) matched, sum(with_click_id) with_click_id, sum(needs_attention) needs_attention
from prepass_enrollment_capture_by_path where day >= current_date - 14 group by 1 order by 2 desc;
```

A path with far fewer captures than its share of enrollments is where the gap is.

## 10. Spot-check a person against Marketo

Open `https://app-ab69.marketo.com/leadDatabase/loadLeadDetail?leadId=<id>&accessZoneId=1` while logged in to Marketo (the lead id is `mk.person.id`). Compare Date MQL, Date SQL, Date Closed Won, Lifecycle Stage, utm fields, GCLID and FBCLID with the row in `mk.person`. The nightly job already compares about 200 random people on the three dates; this checks the rest.

## 11. Rotate the click-ID sync token

1. On the VPS: `python3 -c 'import secrets;print(secrets.token_hex(32))' > /home/claude/.gclid-sync-token` (keep mode 600).
2. In Supabase Edge Functions, Secrets: set `GCLID_SYNC_TOKEN` to the same value (copy it with `ssh ... cat file | pbcopy`; do not paste tokens into chat).

## 12. Tooling limits that surprised us

- Supabase SQL tool: about 2 minutes per call. Chunk big loads by date range.
- Scanning `mk.person.raw` (jsonb) across all people is slow. Use `mk.person_clickid` or real columns.
- Marketo's Smart List "Reporting v2 | Full Marketo Snapshot" (about 640,000 people) does not open in the browser; use All People search or the lead detail URL.
- Marketo bulk export quota 500 MB per day is shared. Always pin end dates on back-fills.
- Browser automation cannot reach an incognito window unless the extension is allowed there and signed in.

## 13. Ownership and monthly QA (no extra keys, no sync jobs)

- **One owner:** Dustin owns the v2 reporting build and its documentation. Nobody else edits the data layer or these docs.
- **The markdown in this folder is the source of truth.** `AGENTS.md` (tool-neutral; `CLAUDE.md` imports it) points any AI tool at it. It is plain text, so it works with Claude, OpenAI or any other model when a person pastes or attaches it.
- **Everyone else observes, the owner decides.** Mike, Adolfo, Carolina and any Hermes agent who sees a number that looks wrong or right comments on the open QA task in ClickUp (parent 86bbz5e81, QA task 86bd6waeq) with the date, the view or dashboard tab, and what they saw. They do not change anything.
- **Monthly QA (owner):** keep the QA task open. Each month: run `verify-docs.sql`, check `prepass_v2_data_status` freshness and the nightly refresh in `mk.refresh_log`, review the comments left that month, tie Overview "All ads" to Hermes totals, spot-check closed won against Marketo, then update the docs for anything that changed and log it in `decisions-and-lessons.md`.
- **Hermes:** it reads the three views through the existing read-only proxy. It does not read these docs. If a Hermes answer is wrong, add it as a comment on the QA task.
- **Giving an AI tool the full context:** attach `agent-brief.md` first, then the pages it names, or let the tool read them from the GitHub repo. Do not add new secrets, sync jobs or tables for this. Weekly deep dives and QA: section 15.
- The table `public.prepass_v2_docs` exists but is empty and unused. Leave it, or drop it when convenient.

## 14. Meta lead-form leads are not reaching Marketo (`meta_lead_arrival`)

1. Confirm the drop: `select (lead_created_at at time zone 'America/Phoenix')::date d, count(*), count(*) filter (where found) from mk.mv_meta_lead_match where lead_created_at >= now() - interval '14 days' group by 1 order by 1;` Normally about 97% are found.
2. Find when the connector stopped: `select max(created_at) from mk.person where lead_source = 'Advertisement' and lower(utm_source) = 'facebook' and original_source_type = 'Web service API';`
3. Open Marketo Admin → LaunchPoint → "Facebook Lead Ads". The usual cause (2026-11-27) is an expired Meta authorization: the service page says the credentials have expired while the list still shows it Active. Re-authorize it as an admin of the PrePass Facebook page, keep the PrePass page selected and offline conversions on. Then watch the Results tab of the live campaign "Add Source Facebook Form" (OP-01 Source and List) for the next form lead. If LaunchPoint is fine, check the CRM access in Meta's Leads Access settings and the n8n workflow "Meta Lead Ads → Marketo Attribution Enrichment".
4. Load the missed leads as on 2026-12-07 (decisions-and-lessons): download each affected form from Meta Business Suite (Instant Forms, filter by Form ID; kept 90 days), keep the latest row per email, create the new people through the Marketo REST API with the connector's fields (the n8n workflows must start with the token-refresh call described there), add everyone to a static backfill list, and request the backfill routing campaign SC4402 with its copied smart list repointed at the new list. Prepare the campaign and smart list first, wait a few minutes, then create and request in one go, within the hour (lesson 15). The missing lead ids: `select lead_id, form_id, campaign_id, lead_created_at from public.prepass_meta_lead_identity i join mk.mv_meta_lead_match m using (lead_id) where not m.found and i.lead_created_at >= '<start>';`
5. Add an approved row to `client_reporting_context` so the readouts explain the gap, and note the dates in known-gaps.md.
6. The issue resolves itself the first day at least 80% of recent form leads are found again.

## 15. Weekly deep dive and QA with Claude

Use a Claude project named "PrePass" so every chat starts from the same instructions and can see earlier weekly chats. Start a new chat for each week or each QA; do not keep one long chat (long chats lose their early detail when they are compacted, lesson 6). The method itself lives in [weekly-deep-dive.md](weekly-deep-dive.md); the project instructions only point to it, because the instructions field holds about 4,000 characters. Change the method in that file, not in the instructions. The ad-platform review needs Claude in Chrome connected in the chat and Dustin's Chrome open and signed in to Meta and Google.

Project instructions (paste once; about 2,100 characters):

```
You are my performance analyst for PrePass, an EIC Agency client. Each chat is a weekly deep dive: find the changes that will most improve the North Star for each business line, and turn them into concrete actions for Adolfo (ad manager).

At the start of every chat, read these files in GitHub repo dustin441/eicagency (read only), in this order:
1. docs/prepass-reporting-v2/weekly-deep-dive.md (the playbook: North Star and goals, start-of-chat checks, data sources, platform checklist, how to find and size opportunities, output format). Follow it.
2. docs/prepass-reporting-v2/agent-brief.md
3. docs/prepass-reporting-v2/known-gaps.md

North Star: SMB cost per closed won; ABM cost per closed won plus 100+ fleet leads and SQLs; FD360 + Compliance cost per MQL and lead quality (never judge it on closed won).

Data: Supabase project hdaftbqteexugqakgdbx. Check public.prepass_v2_data_status and the last 2 days of public.prepass_integrity_log first; if data is stale or an issue is open, tell me before analyzing. Use the v2 views and functions named in the playbook, never master_marketing_performance. Apply the approved notes in public.client_reporting_context (client_key 'prepass').

Ad platforms, in my Chrome with my sign-ins: Meta Ads Manager account act_835557911720709; Google Ads customer 355-243-7936 under the EIC manager account. Find accounts by ID, not name. Never sign me out.

Read only everywhere. Never change Meta, Google, Marketo, the campaign map or the database: no budget edits, pauses, new campaigns or accepted recommendations. Only look and recommend.

ClickUp: weekly review "Review Overall Performance To Guide Ad Manager" (86b0xftjb); budget and Adolfo's updates "Budget Pacing" (86b12yphq). Read last week's actions and Adolfo's replies so you can say whether they worked. Only post to ClickUp when I say so.

Style: plain language, Arizona time, lead with what matters. Every recommendation names the campaign, the change, why, the expected effect on the North Star and when to check it. No emails, names or person ids in anything for Adolfo or PrePass.
```

Weekly kickoff (change the dates):

```
Weekly deep dive, week of Mon <date> to Sun <date>.
Follow the playbook for SMB, ABM and FD360 + Compliance, including the Meta and Google review for the top 3 movers each way.
Also check this week: <anything specific>.
```

For a QA chat, start with "Reporting QA: <what changed>" and follow the monthly routine in section 13.


## 16. People Marketo merged or deleted (`marketo_removals`)

The nightly Marketo load only adds and updates people. When PrePass merges two Marketo records, the losing record disappears from Marketo; before 2026-12-10 it stayed in `mk.person` and both records counted as leads. The n8n workflow "PrePass Marketo removed people (nightly)" (`FFYCkXyGwMTA4odV`, 05:40 UTC) now removes them before the 06:30 load and refresh.

How it works:
- It reads Marketo's Merge Leads activities (type 32, attribute "Merge IDs" lists the losing ids) and the deleted-leads feed for the last 3 days, and looks up every ad-credited person created in the last 60 days by id (catches the few that leave Marketo some other way).
- `mk.record_person_removals(rows, apply, max_delete)` records each id in `mk.person_removed`, copies the `mk.person` row into `person_row`, and deletes it from `mk.person`. Over 1,000 waiting it removes nothing, logs `issue` and opens an issue.
- A manual run of the workflow is a dry run (from 2026-10-01, id check of every ad-credited person since 2025-01-01): it records ids and removes nothing.

Check the last runs:

```sql
select run_at, status, detail from prepass_integrity_log where check_name = 'marketo_removals' order by run_at desc limit 5;
select reason, source, count(*), count(*) filter (where person_row is not null) removed_from_mirror from mk.person_removed group by 1,2;
```

Over the limit: look at what is waiting (`select reason, source, count(*) from mk.person_removed r join mk.person p using (id) group by 1,2;`). If it is a real merge clean-up by PrePass ops, apply with a higher limit: `select mk.record_person_removals('[]'::jsonb, true, <limit>);`, then refresh as in section 5 (or wait for the 06:30 refresh). Tens of thousands at once (the 2026-12-18 list deletion) run past the SQL tool's time limit in one statement: remove them in batches of 25,000 with `set enable_mergejoin = off; set enable_hashjoin = off;` and the same delete-and-copy as the function (decisions-and-lessons 12-18), then call the function for the rest so it logs `ok` and resolves the issue.

Restore one person (for example a wrong `not_found`):

```sql
insert into mk.person select * from jsonb_populate_record(null::mk.person, (select person_row from mk.person_removed where id = <id>));
delete from mk.person_removed where id = <id>;
```

The next nightly id check would remove a person again if Marketo still does not return them, so confirm in Marketo first.

Credit after a merge (since 2026-12-16): campaign tags move to the surviving record inside Marketo (503 of 529 checked), Meta form credit falls back to the email, and enrollment captures stored under the losing id are re-pointed to the survivor through `mk.person_id_final` (built from `merged_into`, follows chains). The first run gave 17 surviving people their capture credit back (8 of them won).

People merged during the day keep counting until the next morning's run. That is expected: the dashboard shows the state of the 06:30 load.
