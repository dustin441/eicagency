# BARBRI Meta — live collector handoff

## Verified deployment (18 December 2026)

- Workflow: `43KYijrTpOWziRdj` — **BARBRI Family - Meta campaign daily to Supabase - 3h**.
- Owner: **EIC team** `BfxBOtXhPSNLHItt`, not a Personal project.
- Published/active version after the bounded lead correction: `cd42dbf3-cf99-43d7-b7c3-5e15318cdea1`.
- Schedule: `0 0 */3 * * *`, America/New_York, i.e. 00:00, 03:00, …, 21:00.
- Each refresh reads the previous **90 complete account-local dates**, excluding today. Initial window: **2026-09-19–2026-12-17**.
- Source nodes are exclusively official Meta Graph API **GET** requests. No ad, campaign, budget, audience, or creative is mutated.
- Reuses managed EIC bearer credential `qVIxwtLD1Kt1tvjA` and managed EIC Postgres credential `rKcovog2xFgGE2Cm`. Tokens/passwords are never inline or exported.
- Temporary workflows deleted with 404 readback. Initial webhook removed and verified HTTP 404.

## Frontend contract

Read these relations **server-side only** using the existing EIC service-role Supabase client. All five have RLS enabled, zero permissive policies, and no SELECT grants for anon/authenticated. Service-role reads were tested independently via PostgREST.

| Brand | Table | Account | Campaign/date rows |
|---|---|---|---:|
| BAR Review | `public.barbri_barreview_meta` | `act_108150949382209` | 714 |
| Professional Education / Professional Skills | `public.barbri_pe_meta` | `act_1221989119242143` | 25 |
| CLS | `public.barbri_cls_meta` | `act_368377843842670` | 206 |
| PowerScore | `public.barbri_powerscore_meta` | `act_494393934484345` | 270 |
| AdaptiBar | `public.barbri_adaptibar_meta` | `act_2183126281912258` — **NO ACCESS** | 0 |

Total connected rows: **1,215**, zero duplicate `(campaign_id,date)` keys. Empty AdaptiBar is **pending access**, not zero performance. **Strafford Webinars is missing**; do not represent the available Professional Skills account as Strafford or as two accounts. PE had no delivery in the reconciled seven-day period; its latest returned activity was 2026-10-13.

Columns and types are defined in `supabase/barbri-meta.sql`: date, campaign_id/name, account_id, currency, timezone, spend, impressions, clicks, purchases, purchase_value, leads, checkouts, conversion_value, conversions, product, updated_at. PK is `(campaign_id,date)`. All accounts are USD. BAR Review/PE/CLS use America/Chicago; PowerScore reports fixed `EST`.

## Metric definitions

- `purchases`: **only** `actions[action_type = offsite_conversion.fb_pixel_purchase]`.
- `purchase_value`: **only** the corresponding key in `action_values`.
- Never sum `purchase`, `omni_purchase`, pixel and other purchase aliases.
- `checkouts`: only `offsite_conversion.fb_pixel_initiate_checkout`.
- `conversion_value` equals canonical purchase_value. When Meta reports purchases without action_values, the stored value is zero **reported value**, not evidence that the real orders were free.
- CLS `leads`: configured exact lead event per campaign, derived from paginated ad-set metadata. Lead Ads → `onsite_conversion.lead_grouped`; website standard Lead → `offsite_conversion.fb_pixel_lead`; configured custom Lead → `offsite_conversion.custom.<id>`. Active ad sets take precedence; otherwise use latest updated ad set. Conflicting active lead configurations fail closed.
- **Bounded exception:** CLS campaign `23851249219100447`, `cls-us-all-meta-paralegal-fullfunnel-leads`, adds exact `offsite_conversion.fb_pixel_lead` to its configured form event. Keys are deduplicated before summing, so a configured website event is never counted twice. Advanced Paralegal and other CLS campaign definitions are unchanged. Never add generic `lead`, `onsite_conversion.lead`, or other aliases.
- **BAR Review FT_Leads only:** campaign `6989147227849` stores `leads = onsite_conversion.lead_grouped + offsite_conversion.fb_pixel_lead` using unique exact keys. Native active ad-set metadata verified `LEAD_GENERATION`, a page, and `ON_AD`; the daily native payload independently contains both distinct event keys. No custom-event alias is included. Purchases, revenue, and BAR Review's purchase-based `conversions` are preserved.
- CLS purchase/traffic campaigns and other brands/campaigns leave `leads = null`. An absent exact action on a verified configured lead campaign is observed zero, not a replacement of unknown/null data.
- `conversions` uses the corrected CLS lead count on lead campaigns and canonical purchases otherwise, including FT_Leads. This generic field is mixed-unit when aggregated across CLS objectives: use separate `leads` and `purchases` fields for distinct KPI cards. FT_Leads UI must read its `leads` and `spend`, not infer leads from `conversions` or replace nulls globally.
- Insights use `action_report_time=impression` and `use_unified_attribution_setting=true`.
- Product classifier (campaign name, case-insensitive, hyphen/underscore normalized): **Advanced Paralegal → Paralegal → Legal Nurse → Other**. Do not reclassify by ad-set names.

## Pagination and persistence

HTTP Request pagination reconstructs the trusted endpoint using `paging.cursors.after` until `paging.next` is absent. It does not copy credential-bearing paging URLs into workflow parameters. CLS ad-set discovery is paginated too. Normalizers explicitly flatten **all input pages**, reject malformed pages and duplicate campaign/date keys, then emit a single complete JSON batch. Postgres `jsonb_populate_recordset` + `ON CONFLICT(campaign_id,date)` writes all records transactionally per brand, returning the actual written count. No `$input.first()` cardinality collapse.

BAR Review initial insights: 2 pages → 714 rows → 714 upserts. Other brands: 25/206/270 → matching writes. Failures stop the execution visibly; branches completed earlier may already have committed, and the next 90-day refresh safely recovers remaining branches. Existing historical dates are not destructively deleted on a refresh.

## Live evidence

Secret-free machine-readable receipt: `/opt/data/tmp/barbri-build/meta-result.json`.

- DDL: execution **258181**, success.
- Initial 90-day backfill: execution **258183**, success.
- Fresh official-API → Supabase reconciliation, **2026-12-11–2026-12-17**: execution **258187**, success; row-level equality across all business fields, with zero missing, extra, or mismatched records.
- Independent RLS/grant/coverage readback: **258190**, success.
- Second 90-day ingestion: **258193**, success. Before/after full-table business hashes excluding updated_at are identical; row counts unchanged.
- Managed DB snapshots: **258192**, **258198**, success.
- 13 deterministic normalizer test groups passed, including alias exclusion, all-item preservation, product precedence, conflicting-event rejection and missing-vs-null semantics.
- Published graph readback: active/current versions equal, nine Meta GET nodes, expected managed credentials, no webhook, no inline secrets.

Seven-day spend: BAR Review **$8,360.41**, PE **$0** (zero returned rows), CLS **$8,983.18**, PowerScore **$3,001.81**. All reconcile exactly; full counts and conversion metrics are in the JSON receipt. CLS native leads: **583**.

## Bounded correction receipt (18 December 2026)

Authoritative correction receipt: `/opt/data/tmp/barbri-build/revision-meta-result.json`. Earlier evidence above describes the **pre-correction snapshot**, not the current lead definition.

Only live nodes `cls normalize` and `barreview normalize` changed. Workflow ID, node IDs, credentials, graph, schedule, settings, and all other brand nodes were preserved. Production was paused during controlled temporary refreshes and reactivated with matching published/current versions; no parallel recurring writer was installed. All five temporary probe/refresh/readback workflows were independently verified deleted (404).

- Managed native discovery: executions **258360**, **258361**.
- CLS-only 90-date refresh: **258363**, **206/206 rows** reconciled.
- BAR Review refresh filtered to **FT_Leads only**: **258364**, **49/49 rows** reconciled; all other BAR Review rows unchanged.
- Warehouse readback: **258365**. Independent daily Python addition of raw native form + website keys equals stored leads on all **90 CLS target dates** and **49 FT_Leads dates**. No PE, PowerScore, or AdaptiBar refresh.
- TDD: observed CLS failure `5 != 8`, fixed and passed; observed FT failure `null != 8`, fixed and passed. Original 13 test groups plus 12 bounded assertions pass; generated target code matches the live-readback workflow artifact.

| Scope / period | Before leads | After leads | Native form + website | After spend USD | After CPL USD |
|---|---:|---:|---:|---:|---:|
| CLS target campaign, 90d | 2,582 | 2,661 | 2,582 + 79 | 28,204.41 | 10.60 |
| CLS target campaign, Dec 1–17 | 1,259 | 1,291 | 1,259 + 32 | 12,259.26 | 9.50 |
| CLS target campaign, Dec 11–17 | 581 | 595 | 581 + 14 | 6,560.35 | 11.03 |
| FT_Leads, 90d window (49 delivered dates) | null | 146 | 66 + 80 | 4,959.92 | 33.97 |
| FT_Leads, Dec 1–17 | null | 63 | 19 + 44 | 1,744.78 | 27.69 |
| FT_Leads, Dec 11–17 | null | 27 | 7 + 20 | 719.55 | 26.65 |

The **Paralegal product** additionally includes one other campaign/date with 2 leads and $57.29, unchanged: product totals **2,584 → 2,663**, month **1,261 → 1,293**, latest seven **583 → 597**. Product latest-seven spend is **$6,617.64**, so product CPL is **$11.08**, distinct from the target campaign's $11.03. Never divide all-CLS/account spend by a Paralegal-only lead denominator. The native re-read revised CLS spend by only **$0.06**; this delivery revision is not a budget change and source/warehouse now agree exactly.

Rollback: restore only the two prior Code-node parameters from the pre-change workflow snapshot, preserve all other workflow configuration, then run a controlled bounded refresh if historical lead values also need rollback. Do not reinstall or create another scheduled collector.

## Operator commands

From the repository root:

```sh
python3 scripts/barbri/meta_test.py          # deterministic, no remote writes
python3 scripts/barbri/meta_verify.py        # fresh 7-day source/DB reconciliation
python3 scripts/barbri/meta_idempotency.py   # controlled 90-day second ingestion + equality proof
python3 scripts/barbri/meta_build.py         # installer; existing receipt reuses current workflow
```

Runtime requires injected `N8N_BASE_URL`, `N8N_API_KEY`, and `META_EIC_N8N_CREDENTIAL_ID`; use existing managed credentials only. No provider token is needed in the local deployment scripts. Installing into a new environment is a privileged operation; do not delete the receipt and reinstall to retry an already-deployed collector. Temporary helpers clean up their own workflows in finally blocks. PostgREST tests use the existing environment service-role/anon keys without logging values.

MCP read-only SQL was unavailable due to a self-signed certificate-chain error. This did **not** block implementation: all schema/data/security operations were executed through the explicitly authorized managed EIC Postgres credential and independently checked through Supabase REST. Python's zoneinfo lacked the legacy EST key; verification uses fixed UTC−05:00 for that account, matching the returned Meta timezone.

No src changes, git commit/push, PR, or frontend/production deployment is included in this backend-only handoff. Review-branch files remain for the parent agent's change-control workflow.
