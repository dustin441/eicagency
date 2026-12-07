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
- **Giving an AI tool the full context:** attach `agent-brief.md` first, then the pages it names. Do not add new secrets, sync jobs or tables for this.
- The table `public.prepass_v2_docs` exists but is empty and unused. Leave it, or drop it when convenient.

## 14. Meta lead-form leads are not reaching Marketo (`meta_lead_arrival`)

1. Confirm the drop: `select (lead_created_at at time zone 'America/Phoenix')::date d, count(*), count(*) filter (where found) from mk.mv_meta_lead_match where lead_created_at >= now() - interval '14 days' group by 1 order by 1;` Normally about 97% are found.
2. Find when the connector stopped: `select max(created_at) from mk.person where lead_source = 'Advertisement' and lower(utm_source) = 'facebook' and original_source_type = 'Web service API';`
3. Check the n8n workflow "Meta Lead Ads → Marketo Attribution Enrichment" executions from that time, then PrePass's Facebook Lead Ads connection in Marketo (Admin) and the CRM access in Meta's Leads Access settings. A disconnected page token is the usual cause.
4. After it is fixed, have PrePass download the missing leads from Meta (kept 90 days) and import them into Marketo. The missing lead ids: `select lead_id, form_id, campaign_id, lead_created_at from public.prepass_meta_lead_identity i join mk.mv_meta_lead_match m using (lead_id) where not m.found and i.lead_created_at >= '<start>';`
5. The issue resolves itself the first day at least 80% of recent form leads are found again.

