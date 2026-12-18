# BARBRI brand dashboards — V1

Six independent clients, separate provider tables, English UI. `/dashboard/barbri` (90-Day Growth Plan) is unchanged. No ad account settings are written.

## Routes and access IDs

- `barbri-barreview` → `/dashboard/barbri-barreview`
- `barbri-adaptibar` → `/dashboard/barbri-adaptibar`
- `barbri-pe` → `/dashboard/barbri-pe`
- `barbri-cls` → `/dashboard/barbri-cls`
- `barbri-criticalpass` → `/dashboard/barbri-criticalpass`
- `barbri-powerscore` → `/dashboard/barbri-powerscore`

Each route requires its own `requireClientAccess` ID. Agency/super-admin access follows the existing portal model. Existing client grants are not silently expanded.

## Review adjustments (same feature branch; no production release)

- Default comparison: completed MTD through yesterday versus the matching number of days in the previous month (clamped to that month's length). Explicit date ranges are independent.
- Monthly pacing sums the available, successfully read platforms and names every omitted platform. An inaccessible Reddit account no longer suppresses valid pacing.
- Monthly budget is optional and manually editable via an authorized pencil control. Writes are scoped to the selected brand and server-verified current month in the existing EIC `budgets` store; no advertising budget is changed.
- Pacing shows budget, completed-month spend, required daily spend, the latest seven complete days' average, and projected total = spend + trailing-seven-day average × days remaining.
- Bar Review excludes Meta `FT_Leads` and LinkedIn `SME firms` / `Government and Enterprise` from its North Stars and pacing. Their spend/leads are retained in **Outside Bar Review pacing**. Raw source rows are not deleted.
- Campaign tables retain immutable internal identity but display campaign names without appended IDs and sort by current spend descending.
- CLS Paralegal Meta leads include the exact native form event plus `offsite_conversion.fb_pixel_lead`, with each action key counted once; aliases are not added again. See the collector note for the refreshed evidence.

## Data plane

Analytics use `createEicSupabaseClient()` from `src/lib/spartaco-supabase-server.ts`, the same EIC data project as Duro Dyne (`lozgnyxixzfxokllevtb`). The default `createServerSupabaseClient()` points at the separate PrePass/auth project and must not be substituted. Vercel already has `SPARTACO_SUPABASE_URL` and `SPARTACO_SUPABASE_SERVICE_ROLE_KEY` for Preview and Production; no new frontend secret is needed.

Tables: `barbri_{brand}_{platform}`. Google: all six brands. Meta: Bar Review, PE, CLS, PowerScore, plus an empty AdaptiBar access-pending table. LinkedIn: Bar Review, PE, CLS. Primary key `(campaign_id,date)`; source campaign IDs, not campaign names, determine identity. RLS is enabled; anon/authenticated analytics access is denied, service-role server reads are used.

## Managed n8n workflows (EIC team project)

- Google: `Gtwpa9UzdcNUMYan`
- Meta: `43KYijrTpOWziRdj`
- LinkedIn: `JHvt16MK0gAVOBPL`

All run every three hours and refresh a rolling 90-day window. Google includes the partial current account-local day; Meta and LinkedIn use 90 completed reporting days. Selected-period comparisons and calendar-month pacing are independent. No ad mutation endpoints exist in the collectors. Controlled-run temporary webhooks are deleted after verification.

Google uses n8n-managed OAuth refresh-body and developer-header credentials derived from the already-authorized BARBRI connection. No token, refresh token, client secret or developer token is embedded in exported nodes/code. OAuth access tokens are runtime response references, with Google execution payload storage disabled. Meta and LinkedIn reuse existing n8n-managed credentials. Google reads always specify manager `8174108318`.

## Metric definitions

Google purchases use `metrics.conversions` for explicit primary purchase action IDs, never `all_conversions`:
- Bar Review: `790929353` (BARBRI GA4 purchase), not the separate Professional Development purchase action.
- PE: `7093373508` (Professional Development - Purchase).
- CLS: `6545473137` purchases; leads `6550465678` and ad calls `575611888`.
- Critical Pass: purchases `6533931021`; its requested generic Conversions and Conversion value remain `metrics.conversions`/`metrics.conversions_value`, including native campaign-specific goal behavior.
- PowerScore: `6545470692` (powerscore.com GA4 purchase).
- AdaptiBar: native Conversion value, currently primarily checkout review `6512581651`. This is **not** labeled purchase revenue; no primary purchase action is available. Secondary purchase events are not substituted.

Meta purchases/revenue use only `offsite_conversion.fb_pixel_purchase` and the corresponding `action_values` key. Purchase aliases are not summed. Checkouts use only `offsite_conversion.fb_pixel_initiate_checkout`. CLS leads use one resolved configured lead event per campaign, not generic lead aliases. See `meta-collector.md`.

LinkedIn preserves native `oneClickLeads`, external website conversions and conversion value separately. Purchases/purchase revenue remain null until a purchase-rule mapping is verified. Native website conversion value is not relabeled as purchase revenue.

CLS products come from campaign-name classification in ingestion; Advanced Paralegal takes precedence over Paralegal. Unknown names stay Other.

## Missing access / scope limits

- Meta AdaptiBar `act_2183126281912258`: unavailable.
- Meta Strafford Webinars: unavailable; PE Meta contains only `act_1221989119242143`, explicitly disclosed as incomplete brand coverage.
- Reddit Bar Review: no managed credential, advertiser ID not verified.
- Reddit AdaptiBarMBE: no managed credential/Ads API authorization.
- LinkedIn access works for all three requested IDs; purchase-event mapping remains unverified, not a credential problem.
- No new brand budget is invented. The UI reads month-scoped EIC `budgets` rows and exposes missing budget/source coverage rather than presenting a partial all-platform total as complete.

## Verification / rollout

Run:

```sh
node --import tsx --test src/services/barbri-brand-core.test.mts src/services/barbri-brand-report.test.mts src/lib/barbri-brand-routes.test.mts src/components/BarbriBrandDashboard.test.mts
node --conditions=react-server --import tsx --test src/services/barbri-brand-server.test.mts
node --test scripts/barbri/google-workflow.test.cjs scripts/barbri/optional-normalize.test.cjs
python3 scripts/barbri/meta_test.py
python3 scripts/barbri/google-reconcile.py
```

The last command requires the existing authorized native BARBRI helper and protected environment. Meta/LinkedIn deployment scripts refuse duplicate installs or use task receipts; inspect existing workflow IDs before running installers. SQL files document already-applied additive migrations, not an unexecuted requirement.

Only the feature branch may be pushed. The user explicitly authorized branch/preview without automatic PR creation because GitHub API authentication is absent; PR is to be opened manually. Dustin must review the final preview/PR before any merge. No main merge, production deployment, alias changes, or deployment deletions are part of this task.

Rollback: leave main unchanged; deactivate only these three workflows if rollback is required. Additive source tables can remain for audit. Do not delete existing provider data or unrelated workflows.
