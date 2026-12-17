# Enrollment capture and the Google click-ID lookup

## Why it exists

People who enroll themselves on PrePass's enrollment site rarely carry ad tags into Marketo. Capture records the ad evidence at the moment they type their contact details so it can be matched to their Marketo person later.

## How it works

1. **Cookie everywhere.** GTM container `GTM-5DV6FHTG` sets a first-party cookie `eic_prepass_attr_v1` (UTMs, `gclid`, `gbraid`, `fbclid`, 90 days, `.prepass.com`) on every prepass.com page.
2. **Entry points.** `enrollment.prepass.com` is the chooser: "Enroll in Bypass only" goes to `/bypass` (sometimes the old site `enroll.prepass.com`, an A/B split), "Enroll in Tolls only" to `/tolls`, "Enroll in PrePass Plus" to `/plus`. The two sites are `enroll.prepass.com` (old) and `enrollment.prepass.com` (new, since 2026-11-23).
3. **Capture tag.** A Custom HTML tag in GTM (hostname must be `enrollment.prepass.com`) listens for a click on `[name="next"]`, reads first name, last name, phone, email and the cookie, and posts them once per email per browser session to the n8n webhook `prepass-self-enrollment-basic-contact-<secret>`. The old site has its own tag that fires at `/fleet-info`.
4. **Capture id includes the path (since 2026-12-02, container v60).** The id looks like `new-<timestamp><random>-bypass`. Read the path with `split_part(enrollment_id, '-', 3)` for ids that start with `new-`. Old-site ids are GUIDs and have no path. The view `prepass_enrollment_capture_by_path` summarizes captures per day and path.
5. **n8n intake** (`Kx9w6zO0c1iNoLFQ`): accepts origins `https://enroll.prepass.com` and `https://enrollment.prepass.com` only; requires a valid email and an enrollment id; blanks empty and `null` values; keeps only a fixed list of attribution fields; upserts into `prepass_self_enrollment_attribution_queue`.
6. **Database trigger** `prepass_clean_attribution_before` removes any remaining placeholder or unfilled-template value before the row is stored.
7. **n8n reconciler** (`ahigpHDp5Y507N6L`): matches the email to a Marketo person, writes the attribution onto the person, and sets the queue status.

## Queue statuses

| Status | Meaning | What to do |
|---|---|---|
| reconciled | Matched to exactly one Marketo person and attribution written | Nothing |
| ambiguous | More than one Marketo person has this identity (duplicates) | Merge duplicates in Marketo (PrePass marketing ops). Retrying does not help. The queue still carries one person id and V2 credits that person |
| error (`attribution_history_review_required`) | The person already has different attribution, or lineage is unproven; the reconciler deliberately did not overwrite | Review. V2 still credits from the queue row |
| retry (`marketo_not_ready`) | No Marketo person found yet. Most are people who typed their contact details and never finished enrolling | Usually none; only about 6% of these exist in the enrollment table |
| expired | Gave up after a long wait | None |

## Known behavior

- Capture coverage of enrollment closes is 17% for people enrolled before 2026-11-18 and 44% for people enrolled afterwards (checked 2026-12-02). On 2026-12-16: about 80% for people created since 2026-11-23 (325 of 406 closes Nov 30 to Dec 15, 4 of them matched only by phone) and 32% for people created earlier. Captures arrive daily from both sites and all three paths. Of 134 people captured Dec 1 to 14 with a campaign tag, 111 were credited; 10 had lost the credit to a Marketo merge (fixed 2026-12-16, runbook 16) and 7 were customers who had already closed.
- A click ID alone in the queue does not credit a campaign (the Google lookup below fixes that for Google; Meta click IDs cannot be resolved).

## Google click-ID lookup

- Purpose: turn a Google click ID into the Google Ads campaign that produced it, so the person is credited to that campaign instead of being "unidentified".
- Job: `/home/claude/bin/gclid_sync.py` on the main VPS (`claude` user cron, 05:50 UTC). It asks the `gclid-sync` edge function for pending click IDs (people with no segment, created in the last 89 days, not already resolved), queries Google Ads `click_view` once per day (the click can be up to 7 days before the form fill), and posts results back. Not-found click IDs are retried after 3 days.
- Limits: Google keeps click data 90 days; older click IDs stay unidentified. Same-day clicks can take hours to appear.
- Storage: `public.prepass_gclid_campaign` (`gclid`, `campaign_id`, `campaign_name`, `click_date`, `status` found or not_found). Credit happens in `mk.mv_person_assign` (tier 5).
- Check it: `tail /home/claude/gclid_sync.log` on the VPS, and `select status, count(*) from prepass_gclid_campaign group by 1`.
- First run on 2026-12-02: 127 pending, 123 found. 127 people credited (120 SMB, 5 ABM, 2 FD360), 23 of them closed won.
