# BARBRI Meta — live collector handoff

## Verified deployment (18 December 2026)

- Workflow: `43KYijrTpOWziRdj` — **BARBRI Family - Meta campaign daily to Supabase - 3h**.
- Owner: **EIC team** `BfxBOtXhPSNLHItt`, not a Personal project.
- Published/active version: `e1089ea9-c90b-42e3-a6e7-6f9296af8f53`.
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
- CLS `leads`: one configured exact lead event per campaign, derived from paginated ad-set metadata. Lead Ads → `onsite_conversion.lead_grouped`; website standard Lead → `offsite_conversion.fb_pixel_lead`; configured custom Lead → `offsite_conversion.custom.<id>`. Active ad sets take precedence; otherwise use latest updated ad set. Conflicting active lead configurations fail closed. No generic lead aliases are summed.
- CLS purchase/traffic campaigns have `leads = null`; other brands also leave leads null. An absent exact action on a configured lead campaign is zero.
- `conversions` uses the exact configured CLS lead count on lead campaigns and canonical purchases otherwise. This generic field is mixed-unit when aggregated across CLS objectives: use the separate leads and purchases fields for distinct KPI cards.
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
