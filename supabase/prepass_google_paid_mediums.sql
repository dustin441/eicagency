-- PrePass v2: Google Display, YouTube and Demand Gen count as paid (applied 2026-12-15).
--
-- Why: v2 treated Google as paid only for search mediums (cpc, pmax, performancemax, search, paid, ppc).
-- People who arrived with utm_source google and a Display, YouTube or Demand Gen medium, and had no campaign
-- credit, were read as organic and left out of the ad totals. Marketo also sometimes joins duplicated URL
-- parameters into one value ("google,google", "display,cpc"), which matched nothing.
-- Effect measured before applying: 164 more people counted as "Ads, campaign not identified" (151 Google,
-- 13 Meta via the original UTM source), 13 of them created in 2026 and 1 since 2026-09-01; 14 wins, none
-- in the 2025 year-over-year windows. Channel labels changed for 128 people (10 in 2026). Segment and
-- campaign credit do not use the channel and did not change.
--
-- Procedure: runbooks.md section 4 (build _next, re-point dependents, swap by rename, never CASCADE).

-- 1. Channel label. First value only when Marketo joined two; Google/YouTube display and video mediums are paid_other.
create or replace function mk.channel(lead_source text, medium text, source text)
returns text
language sql
immutable
as $fn$
  select case
    when m in ('event','booth badge scan','webinar') or lead_source in ('Trade Show','Seminar') then 'event'
    when s ~ '^(facebook|fb|meta|instagram|ig|messenger|audience_network|threads)($|[_ -])' or lead_source = 'Facebook Lead Ads' then 'paid_social'
    when s like 'linkedin%' then 'paid_social'
    when s in ('google','bing') and m in ('cpc','pmax','performancemax','search','paid','ppc','paid_search') then 'paid_search'
    when (s in ('google','youtube') or s like 'google-ads%')
         and m in ('display','demandgen','demand_gen','demangen','youtube','video','paid_video','banner','discovery','paid','cpc') then 'paid_other'
    when lead_source = 'Advertisement' then 'paid_other'
    when lead_source in ('External Referral','Partner Lead Registration','Employee Referral','Word of Mouth') then 'referral_partner'
    when lead_source in ('Sales Development Rep (SDR)','Outbound') then 'sales_outbound'
    when lead_source = 'Online Enrollment' then 'online_enrollment'
    when lead_source in ('Inbound','Website') or s in ('chatgpt.com','google','bing') then 'organic_inbound'
    when coalesce(lead_source,'') = '' and s = '' then 'unattributed'
    else 'other' end
  from (select lower(btrim(split_part(coalesce(source,''), ',', 1))) as s,
               lower(btrim(split_part(coalesce(medium,''), ',', 1))) as m) x
$fn$;

-- 2. Unidentified ads, new version. Changes: wider Google mediums (and source youtube / google-ads*),
--    first value of joined UTM values, and the original UTM source/medium also counts (not only the current one).
create materialized view mk.mv_ad_unidentified_next as
with qq as (
  select q.marketo_person_id as id,
         min(q.first_captured_at) filter (where coalesce(q.attribution ->> 'gclid', '') <> '') as cap_g,
         min(q.first_captured_at) filter (where coalesce(q.attribution ->> 'fbclid', '') <> '') as cap_f
  from prepass_self_enrollment_attribution_queue q
  where q.marketo_person_id is not null
  group by q.marketo_person_id
), s as (
  select a.id, a.created_at, a.date_mql, a.date_sql, a.date_closed_won,
         coalesce(c.g, false) or qq.cap_g is not null and (a.date_closed_won is null or qq.cap_g <= a.date_closed_won + interval '1 day') as g,
         coalesce(c.f, false) or qq.cap_f is not null and (a.date_closed_won is null or qq.cap_f <= a.date_closed_won + interval '1 day') as f,
         ((x.cs in ('google','youtube') or x.cs like 'google-ads%')
            and x.cm in ('cpc','pmax','performancemax','search','paid','ppc','paid_search','display','demandgen','demand_gen','demangen','youtube','video','paid_video','banner','discovery'))
         or ((x.os in ('google','youtube') or x.os like 'google-ads%')
            and x.om in ('cpc','pmax','performancemax','search','paid','ppc','paid_search','display','demandgen','demand_gen','demangen','youtube','video','paid_video','banner','discovery')) as ug,
         (x.cs = 'bing' and x.cm in ('cpc','search','paid','ppc','paid_search'))
         or (x.os = 'bing' and x.om in ('cpc','search','paid','ppc','paid_search')) as ub,
         x.cs ~ '^(facebook|fb|meta|instagram|ig|messenger|audience_network|threads)($|[_ -])' or x.cs like 'instagram%'
         or x.os ~ '^(facebook|fb|meta|instagram|ig|messenger|audience_network|threads)($|[_ -])' or x.os like 'instagram%'
         or p.lead_source = 'Facebook Lead Ads' as um_meta,
         x.cs like 'linkedin%' or x.os like 'linkedin%' as ul,
         p.lead_source = 'Advertisement' as adv
  from mk.mv_person_assign a
  join mk.person p on p.id = a.id
  left join mk.person_clickid c on c.id = a.id
  left join qq on qq.id = a.id
  cross join lateral (select lower(btrim(split_part(coalesce(p.utm_source,''), ',', 1))) as cs,
                             lower(btrim(split_part(coalesce(p.utm_medium,''), ',', 1))) as cm,
                             lower(btrim(split_part(coalesce(p.original_utm_source,''), ',', 1))) as os,
                             lower(btrim(split_part(coalesce(p.original_utm_medium,''), ',', 1))) as om) x
  where a.segment is null
)
select id, created_at, date_mql, date_sql, date_closed_won,
       case when (g or ug) and (f or um_meta) then 'Mixed'
            when g or ug then 'Google'
            when f or um_meta then 'Meta'
            when ub then 'Bing'
            when ul then 'LinkedIn'
            else 'Unknown' end as platform,
       case when g or f then 'click_id'
            when ug or ub or um_meta or ul then 'utm_source'
            else 'lead_source_only' end as signal,
       case when g or f then 'high'
            when ug or ub or um_meta or ul then 'medium'
            else 'low' end as confidence
from s
where g or f or ug or ub or um_meta or ul or adv;

create unique index mv_ad_unidentified_next_id on mk.mv_ad_unidentified_next (id);
create index mv_ad_unidentified_next_won on mk.mv_ad_unidentified_next (date_closed_won);
revoke all on mk.mv_ad_unidentified_next from anon, authenticated;
grant select on mk.mv_ad_unidentified_next to service_role;

-- 3. Re-point the two dependent views (same text, new object under the old alias), then swap by rename.
create or replace view public.prepass_v2_unidentified_daily as
select day, platform, confidence, sum(leads) as leads, sum(mqls) as mqls, sum(sqls) as sqls, sum(closed_won) as closed_won
from (
  select (mv_ad_unidentified.created_at at time zone 'UTC')::date as day, mv_ad_unidentified.platform, mv_ad_unidentified.confidence, 1 as leads, 0 as mqls, 0 as sqls, 0 as closed_won
  from mk.mv_ad_unidentified_next mv_ad_unidentified
  union all
  select (mv_ad_unidentified.date_mql at time zone 'UTC')::date, mv_ad_unidentified.platform, mv_ad_unidentified.confidence, 0, 1, 0, 0
  from mk.mv_ad_unidentified_next mv_ad_unidentified where mv_ad_unidentified.date_mql is not null
  union all
  select (mv_ad_unidentified.date_sql at time zone 'UTC')::date, mv_ad_unidentified.platform, mv_ad_unidentified.confidence, 0, 0, 1, 0
  from mk.mv_ad_unidentified_next mv_ad_unidentified where mv_ad_unidentified.date_sql is not null
  union all
  select (mv_ad_unidentified.date_closed_won at time zone 'UTC')::date, mv_ad_unidentified.platform, mv_ad_unidentified.confidence, 0, 0, 0, 1
  from mk.mv_ad_unidentified_next mv_ad_unidentified where mv_ad_unidentified.date_closed_won is not null
) u
group by day, platform, confidence;

create or replace view public.prepass_v2_fleet100_daily as
select (a.created_at at time zone 'UTC')::date as day,
       case when a.segment is not null then a.segment when u.id is not null then 'ADS_UNIDENTIFIED' else 'NOT_FROM_ADS' end as source_segment,
       case when a.segment is not null then a.label when u.id is not null then 'Ads, campaign not identified' else coalesce(a.channel, 'unknown') end as source,
       coalesce(a.fleet_band, '100+ (vehicle count)') as fleet_band,
       count(*) as leads, count(a.date_mql) as mqls, count(a.date_sql) as sqls, count(a.date_closed_won) as closed_won
from mk.mv_person_assign a
left join mk.mv_ad_unidentified_next u on u.id = a.id and u.confidence = any (array['high','medium'])
where a.fleet100
group by 1, 2, 3, 4;

alter materialized view mk.mv_ad_unidentified rename to mv_ad_unidentified_prev;
alter index mk.mv_ad_unidentified_id rename to mv_ad_unidentified_prev_id;
alter index mk.mv_ad_unidentified_won rename to mv_ad_unidentified_prev_won;
alter materialized view mk.mv_ad_unidentified_next rename to mv_ad_unidentified;
alter index mk.mv_ad_unidentified_next_id rename to mv_ad_unidentified_id;
alter index mk.mv_ad_unidentified_next_won rename to mv_ad_unidentified_won;

-- 4. Then refresh: mk.mv_person_funnel, mk.mv_person_assign, mk.mv_ad_unidentified (concurrently), or wait for the
--    06:30 UTC refresh. Drop mk.mv_ad_unidentified_prev later, by hand, once totals are confirmed.
