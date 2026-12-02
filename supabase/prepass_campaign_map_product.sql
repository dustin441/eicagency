-- 2026-12-02: products as their own lines in the V2 product table (Mobile App, GPS Toll Verification, Plus), all part of SMB.
-- Applied to production already. Safe to re-run.
alter table public.prepass_campaign_map add column if not exists product text;

update public.prepass_campaign_map set product = 'GPS Toll Verification'
 where status <> 'rejected' and (label ilike '%gps%toll%' or label ilike 'GPS TV%' or label ilike 'Toll GPS%' or label ilike '%gpstoll%');
update public.prepass_campaign_map set product = 'Mobile App'
 where status <> 'rejected' and product is null and (label ilike '%mobile%app%' or label ilike '%mobileapp%' or label ilike 'App | Mobile%');
update public.prepass_campaign_map set product = 'Plus'
 where status <> 'rejected' and product is null and (label ~* '(^|[^a-z])plus([^a-z]|$)');
update public.prepass_campaign_map set segment = 'SMB', updated_at = now()
 where status <> 'rejected' and segment = 'Unassigned' and product in ('GPS Toll Verification','Mobile App','Plus');
-- Marketo-tag aliases for Bypass campaigns carry product Bypass.
update public.prepass_campaign_map set product = 'Bypass'
 where status <> 'rejected' and product is null and note like 'alias 2026-12-02%' and label ilike '%bypass%';
-- prepass_segment_media now reads product from this column for spend (by campaign id) and for people (by label), falling back to the ad platform Product column.
