# Attribution logic

The single place this logic lives is the materialized view `mk.mv_person_assign` (one row per Marketo person). Everything else (dashboard pages, Hermes views, readouts) reads it.

## Counting rules

- Leads are counted on the day the person was created (UTC).
- MQL, SQL and closed won are counted on the day each stage happened ("events" view). The dashboard also shows a "cohort" view: people who signed up in the window and later reached the stage. Both are correct; they answer different questions and differ by design.
- All dates are UTC. Marketo dates arrive as plain dates.
- Spend, clicks and impressions come from `meta_campaigns` and `google_campaigns` and are assigned to a segment only through the campaign map.
- A person is in at most one segment. People without any evidence have no segment and are not in any ad row.

## Segments

1. **ABM override:** a person whose fleet is 100+ vehicles (fleet band 101-500 or 500+, or vehicles between 100 and 50,000) is ABM, whatever campaign they came from. SMB campaign spend stays with SMB; the people count in ABM. The Overview "crossover" note shows how many.
2. Otherwise the segment is the segment of the campaign the person was credited to (SMB, ABM, FD360).
3. Campaign map segments `Unassigned` and `Event` are not reported segments. People credited to them have no segment.

## Credit order (first match wins)

1. **Own campaign tag.** The person's Marketo `utm_campaign_id`, or their normalized `utm_campaign` name, matches a row in `prepass_campaign_map`.
2. **Meta lead form.** The person is matched to a Meta lead in `prepass_meta_lead_identity` (by id, else email hash) through `mk.mv_meta_lead_match`. Valid if the lead was created no later than a day after the close.
3. **Enrollment capture.** The first row in `prepass_self_enrollment_attribution_queue` with a matched Marketo person and a campaign id or campaign name. A click ID alone does not credit a campaign.
4. **First Google ad call.** The person's phone matches the first tracked Google ad call (`call_google`, caller numbers exist from Aug 2026). For people not yet won, any time; for closed-won, the call must be no later than a day after the close and the close within 60 days of the call.
5. **Google click ID.** The person's Google click ID was looked up in Google Ads (`prepass_gclid_campaign`) and resolved to a campaign. The click must be no later than a day after the close. This is the lowest priority so it never changes a credit made by a stronger source.

Each tier only applies when no higher tier matched. Lower tiers never override higher ones.

## Normalizing names

A campaign name is matched after lowercasing and removing every character except `a-z` and `0-9`. The map key is therefore a slug such as `leadadsweighstationbypassrmktcbosmb`.

## The campaign map (`public.prepass_campaign_map`)

| Column | Meaning |
|---|---|
| `platform` | `meta` or `google` (key is the platform campaign id), or `utm` (key is the normalized name of what Marketo recorded) |
| `match_key` | The campaign id or normalized name |
| `label` | The campaign name shown on the dashboard |
| `segment` | SMB, ABM, FD360, Unassigned, Event |
| `status` | `auto` (seeded from a name tag like `[SMB]`), `approved` (reviewed by Dustin), `rejected` (ignored everywhere) |
| `product` | Optional product line shown in the product table: Bypass, Tolls, Mobile App, GPS Toll Verification, Plus. Overrides the ad platform's own Product column |
| `note` | Why a row exists. Alias rows start with `alias YYYY-MM-DD` |

If one key appears on several platforms, priority is meta, then google, then utm.

**Aliases.** Marketo records a slightly different campaign name than the ad platform (for example `LeadAds-WeighStationBypass|Rmkt|Cbo` versus `Lead Ads - Weigh Station Bypass | Rmkt | Cbo [SMB]`). An alias is a `utm` row whose key is the Marketo slug. See runbooks.md for the safe procedure. A rejected row stops applying immediately after the next refresh.

**Product lines inside SMB (decided 2026-12-02).** Mobile App (includes Mobile Alerts, which PrePass describes as an app feature), GPS Toll Verification (includes "Toll Verification"), Plus, Tolls (all other toll campaigns) and Bypass are all part of SMB. Each is its own product row on the SMB page. Partner campaigns stay Unassigned on purpose (short-lived partner effort, about $35K of 2025 spend).

## Click IDs

- Google: `gclid`. Only Google Ads adds it, so it is treated as an ad click. Meta: `fbclid`. Meta appends it to any outbound link click from Facebook or Instagram, so it is mostly but not strictly paid. PrePass runs very little organic social, so it is treated as an ad.
- Sources: Marketo person fields `gclid` and `FBCLID` (stored as `mk.person_clickid`, with the Google value in `gclid`), and the enrollment capture queue.
- Never trust the text. `mk.valid_clickid()` rejects empty values, `null`, `undefined`, `none`, `n/a`, `test`, `unknown` and anything shorter than 10 characters. The literal text `null` was found on old Marketo records.
- A trigger on the capture queue strips the same placeholders (and unfilled templates such as `{{gclid}}`) from the stored attribution.

## Unidentified ads (`mk.mv_ad_unidentified`)

People with no segment but with ad evidence. They are counted in the ad total and are never assigned to a segment, campaign, Google or Meta row.

| Confidence | Evidence | Counted as ads? |
|---|---|---|
| high | A valid Google or Meta click ID | Yes |
| medium | UTM source Google or Bing with a paid medium, UTM source Facebook, Instagram, Meta or LinkedIn, or lead source Facebook Lead Ads | Yes |
| low | Lead source "Advertisement" and nothing else | No. Shown as a separate note ("possible") because it is a default label |

Platform is Google, Meta, Bing, LinkedIn, Mixed (both Google and Meta evidence, counted in the total only) or Unknown.

Dashboard: the Overview adds a row "Ads, campaign not identified" and an "All ads" total. Hermes views carry the same people as segment value `ADS_UNIDENTIFIED`.

Cost per closed won exists in two forms: per segment (segment spend / segment wins) and for all ads (all segment spend / (all segment wins + unidentified wins)).

## Spend

- `prepass_v2_segment_daily_base` and `prepass_v2_campaign_monthly_base` join spend to the map by platform campaign id and keep only campaigns mapped to SMB, ABM or FD360.
- A campaign with spend and no map row, or mapped to Unassigned, has its spend in no segment and therefore not in "All ads" spend. The nightly check `unmapped_campaigns` opens a task when a new campaign has spend above $25. New campaigns whose name carries `[SMB]`, `[ABM]` or `[FD360]` (or `compliance`) are mapped automatically.

## What is deliberately not in v2

- Rep calls and emails: they are not in Marketo (zero activity rows). They live in Microsoft Dynamics. Marketo and Dynamics sync, but we have no read access to Dynamics.
- FD360 closed won in Marketo is small and incomplete (those leads move to HubSpot).
- Closed won for ABM and SMB comes from Marketo's `Date Closed Won`. Roughly 85% of all closed won is not credited to any ad segment (partners, organic, enrollments with no captured ad path).
