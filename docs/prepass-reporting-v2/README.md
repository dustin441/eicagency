# PrePass Reporting v2: start here

Last verified: 2026-12-02. Owner: Dustin (data and dashboard changes). Adolfo creates tasks and QA. Mike reviews after Adolfo.

This folder is the single source of truth for how PrePass Reporting v2 is built. It exists so that any person, any Claude session and any Hermes agent can understand the system without rereading old chats. If you change how anything here works, update the matching file in the same pull request (see "Keeping this current").

## What v2 is, in one paragraph

Marketo is the source of truth for people and their lifecycle dates (lead, MQL, SQL, closed won). It is copied into Supabase every night (schema `mk`). Ad spend comes from the raw Meta and Google tables. Each person is credited to at most one campaign and one segment (SMB, ABM or FD360) using a fixed order of evidence. People who clearly came from ads but cannot be tied to a campaign are counted in the ad total as "unidentified". The dashboard at analytics.eic.agency/dashboard/reporting-v2 and the team's Hermes agents all read the same database logic, so their numbers tie.

## Read in this order

| File | Read it when you need to know |
|---|---|
| [agent-brief.md](agent-brief.md) | A one-page brief any AI model can load before answering questions from the data (definitions, how to compute common answers, what not to claim) |
| [architecture.md](architecture.md) | What runs where, on what schedule, and which credentials it uses (names only, never values) |
| [attribution-logic.md](attribution-logic.md) | Exactly how a person gets credited to a segment, campaign, product, or "unidentified ads" |
| [enrollment-capture.md](enrollment-capture.md) | How self-enrollment ad tracking works (GTM, n8n, queue, Marketo) and the Google click-ID lookup |
| [data-dictionary.md](data-dictionary.md) | Every v2 table, view, materialized view and function, and which old objects to leave alone |
| [runbooks.md](runbooks.md) | Step-by-step procedures: add a campaign, add an alias, change a materialized view safely, onboard a Hermes user |
| [qa-and-health.md](qa-and-health.md) | Nightly checks, what the numbers should satisfy, and how to spot-check against Marketo |
| [decisions-and-lessons.md](decisions-and-lessons.md) | Why things are the way they are, with dates, and mistakes not to repeat |
| [known-gaps.md](known-gaps.md) | What is not tracked or not yet fixed |
| [weekly-deep-dive.md](weekly-deep-dive.md) | How the weekly performance deep dive is run: North Star per business line, data sources, the Meta and Google checklist, how to find and size opportunities for the ad manager |
| [verify-docs.sql](verify-docs.sql) | Queries that check these docs still match the live database |

## Ten rules that prevent most mistakes

1. Marketo is authoritative for people and dates. Meta and Google are authoritative for spend. Do not "fix" a number by editing mirrored data.
2. One person, one segment. A person is never counted in two segments.
3. Totals must tie: all-ads closed won = SMB + ABM + FD360 + ADS_UNIDENTIFIED. If they do not, something broke.
4. Never credit a campaign you cannot prove. Unprovable ad evidence goes to unidentified ads, not to a guess.
5. A click ID that is the text `null` (or any placeholder) is not a click ID. Use `mk.valid_clickid()`.
6. Before aliasing a campaign tag to a segment, count how many people carry it and what share have an ad source. A default tag on 136,000 people once got mapped by mistake (see decisions-and-lessons.md).
7. Changing a materialized view that other objects depend on: build the new copy, re-point dependents, swap by rename. The database client in our tooling blocks every DROP. Never use CASCADE.
8. Apply a new materialized view before the function or view that reads it, or the dashboard briefly errors.
9. The Supabase SQL tool stops at about 2 minutes. Chunk big scans. Avoid scanning `mk.person.raw` across all people in one query.
10. Test leads exist in Marketo (company "ZZ TEST EIC Tracking DO NOT CONTACT"). Ignore or delete them; never report on them.

## Where things live

- Database: Supabase project "PrePass Ad Assistant", ref `hdaftbqteexugqakgdbx`. Not the "EIC Clients" project.
- Dashboard code: GitHub `dustin441/eicagency`, pages under `src/app/dashboard/reporting-v2`, SQL in `supabase/`. `main` is protected: push a branch, Dustin merges.
- ClickUp: parent task 86bbz5e81 "v2 Reporting Update"; QA task 86bd6waeq.
- Hermes data access: a read-only proxy exposes three views. See architecture.md.

## Keeping this current

- Any change to credit order, segment rules, the campaign map rules, schedules, or object names must update the matching file here in the same pull request. `AGENTS.md` (the tool-neutral instruction file, also imported by `CLAUDE.md`) points every human, Claude session and other AI tool at this folder. The owner (Dustin) keeps this folder current as part of the monthly QA described in runbooks.md section 13.
- After changes, run the queries in `verify-docs.sql`. If an answer differs from what a file says, fix the file.
- Put "why" in decisions-and-lessons.md with the date. Put open problems in known-gaps.md and remove them when fixed.
- Database objects carry short comments pointing back to these files.
