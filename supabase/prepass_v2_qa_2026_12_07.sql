-- PrePass Reporting v2 QA, 2026-12-07. Applied to hdaftbqteexugqakgdbx before this pull request was opened.
-- See docs/prepass-reporting-v2/decisions-and-lessons.md (2026-12-07 entries).
--
-- Applied in this order:
--   1. prepass_sales_overview_imports_20261207            -> supabase/prepass_sales_overview.sql (adds `imports`)
--   2. prepass_v2_map_fold_marketo_tags_20261207           -> below
--   3. prepass_meta_lead_arrival_check_20261207 (+ _signature_20261207) -> supabase/prepass_meta_lead_arrival_check.sql
--
-- 2. Fold Marketo tag text rows into the campaign they belong to (Adolfo's "(Marketo tag)" duplicate rows).
-- Two-version campaigns go to the original version: it ran until late March 2026 and holds nearly all tagged people.
-- Takes effect at the next mk.refresh_summaries(). Undo: set label back to the text quoted in each row's note.
update public.prepass_campaign_map t
set label = c.label, segment = c.segment, product = coalesce(c.product, t.product),
    note = trim(both ' ' from coalesce(t.note, '') || ' Folded into its campaign 2026-12-07 (was "' || t.label || '").'),
    updated_at = now()
from (values
  (1643, 'Lead Ads - Article | Retarget & LL | Cbo [SMB]'),
  (1667, 'Lead Ads - Weigh Station Bypass | Lookalike Costumers | Cbo [SMB]'),
  (1657, 'Lead Ads - More Coverage Bypass | Lookalike Costumer | Cbo [SMB]'),
  (1653, 'Lead Ads - Mobile App | Interests | Cbo [SMB]'),
  (1659, 'Lead Ads - More Coverage Bypass | Rmkt | Cbo [SMB]'),
  (1665, 'Lead Ads - Weigh Station Bypass | LL MQL | DOT [SMB]'),
  (1664, 'Lead Ads - Weigh Station Bypass | LL | Cbo | New Video - Test [SMB]'),
  (1662, 'Lead Ads - Weigh Station Bypass | Interests | Cbo - Z'),
  (1656, 'Lead Ads - More Coverage Bypass | Interests | Cbo - Z'),
  (1655, 'Lead Ads - Mobile App - Retargeting & LL Visits [SMB]'),
  (1672, 'Lead Ads - Weigh Station Bypass | SayPrimer | BestAds [SMB]'),
  (1703, 'Lead Ads - GPS Toll Verification Retargeting - Z')
) v(id, target)
cross join lateral (
  select m.label, m.segment, m.product from public.prepass_campaign_map m
  where m.label = v.target and m.platform in ('meta', 'google') and m.status <> 'rejected' order by m.id limit 1
) c
where t.id = v.id and t.label like '%(Marketo tag)%';
