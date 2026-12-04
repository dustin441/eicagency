-- PrePass Reporting v2: fixes from Adolfo's V2 QA, applied 2026-12-04 by Claude for Dustin (project hdaftbqteexugqakgdbx).
-- Applied as three Supabase migrations, in this order:
--   1) prepass_v2_qa_fix_channel_and_map_20261204
--   2) prepass_v2_qa_build_person_assign_next_20261204   (then old vs new compared person by person before the swap)
--   3) prepass_v2_qa_swap_assign_unidentified_fleet100_20261204
-- Between 1 and 2: refresh materialized view concurrently mk.mv_person_funnel;  After 3: refresh materialized view concurrently mk.mv_stage_nurture;
-- What changed and why: docs/prepass-reporting-v2/decisions-and-lessons.md (2026-12-04 entries).
-- Database is the source of truth: pg_get_viewdef('mk.mv_person_assign'), pg_get_viewdef('mk.mv_ad_unidentified'),
-- pg_get_viewdef('public.prepass_v2_fleet100_daily'), pg_get_functiondef('mk.channel(text,text,text)'::regprocedure).
--
-- Rollback (reverses behaviour, not data): rebuild mk.mv_person_assign with
--   case when fleet100 then 'ABM' when coalesce(cs0,'') in ('SMB','ABM','FD360') then cs0 end as segment
-- and without the platform-name UNION in lk0, using the same _next / compare / rename procedure (runbooks.md 4);
-- set the four 'QA 2026-12-04' map rows to status 'rejected'; restore mk.channel's Meta test to
--   lower(coalesce(source,'')) in ('facebook','fb','meta','instagram').

------------------------------------------------------------------------------------------------------------------------
-- 1) prepass_v2_qa_fix_channel_and_map_20261204
------------------------------------------------------------------------------------------------------------------------
-- Meta placement sources (Facebook_Mobile_Feed, Instagram_Stories, ...) were read as organic.
CREATE OR REPLACE FUNCTION mk.channel(lead_source text, medium text, source text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when lower(coalesce(medium,'')) in ('event','booth badge scan','webinar') or lead_source in ('Trade Show','Seminar') then 'event'
    when lower(coalesce(source,'')) ~ '^(facebook|fb|meta|instagram|ig|messenger|audience_network|threads)($|[_ -])' or lead_source = 'Facebook Lead Ads' then 'paid_social'
    when lower(coalesce(source,'')) like 'linkedin%' then 'paid_social'
    when lower(coalesce(source,'')) in ('google','bing') and lower(coalesce(medium,'')) in ('cpc','pmax','performancemax','search','paid','ppc') then 'paid_search'
    when lead_source = 'Advertisement' then 'paid_other'
    when lead_source in ('External Referral','Partner Lead Registration','Employee Referral','Word of Mouth') then 'referral_partner'
    when lead_source in ('Sales Development Rep (SDR)','Outbound') then 'sales_outbound'
    when lead_source = 'Online Enrollment' then 'online_enrollment'
    when lead_source in ('Inbound','Website') or lower(coalesce(source,'')) in ('chatgpt.com','google','bing') then 'organic_inbound'
    when coalesce(lead_source,'') = '' and coalesce(source,'') = '' then 'unattributed'
    else 'other' end
$function$;

-- Name keys for Compliance campaigns whose Marketo records carry the campaign name (before the [SMB] rename) but no campaign ID.
INSERT INTO public.prepass_campaign_map (platform, match_key, label, segment, status, note) VALUES
 ('utm','leadsvideoscompliance202611','Leads | VIDEOS | Compliance | 2026-11','FD360','approved','QA 2026-12-04: name before [SMB] rename; Marketo has name, no campaign ID'),
 ('utm','trafficvideoscompliance202611','Traffic | VIDEOS | Compliance | 2026-11','FD360','approved','QA 2026-12-04: name before [SMB] rename'),
 ('utm','demandgencompliance202611','Demand Gen | Compliance | 2026-11','FD360','approved','QA 2026-12-04: name before [SMB] rename'),
 ('utm','prepasscompliance202611','Demand Gen | Compliance | 2026-11','FD360','approved','QA 2026-12-04: Google UTM tag prepass_compliance_2026_11; only Google compliance campaign live since 11/26; 2 of 2 click-ID lookups confirm')
ON CONFLICT (platform, match_key) DO NOTHING;

-- Marketo shorthand tags proven to be the same campaign (>=90% of tagged people carry that campaign ID). Other tags are older campaigns.
UPDATE public.prepass_campaign_map
   SET label = 'Lead Ads - J&M New Videos | Retarget & LL | Cbo [SMB] NEW FORM', status = 'approved', updated_at = now(),
       note = coalesce(note || ' | ', '') || 'QA 2026-12-04: relabeled, 1355 of 1408 tagged people carry this campaign ID'
 WHERE platform = 'utm' AND match_key = 'leadadsjmnewvideosretargetllcbosmb';
UPDATE public.prepass_campaign_map
   SET label = '[Lead Ads] ByPass | SMB | 1_1c_Why-Stop', status = 'approved', updated_at = now(),
       note = coalesce(note || ' | ', '') || 'QA 2026-12-04: relabeled, 71 of 76 tagged people carry this campaign ID'
 WHERE platform = 'utm' AND match_key = 'leadadsbypasssmb11c';

------------------------------------------------------------------------------------------------------------------------
-- 2) prepass_v2_qa_build_person_assign_next_20261204
------------------------------------------------------------------------------------------------------------------------
-- Change 1: segment = segment of the credited campaign only (no 100+ fleet => ABM override). fleet100 kept as a column.
-- Change 2: every platform name of a mapped campaign is a name key at the lowest priority (4).
CREATE MATERIALIZED VIEW mk.mv_person_assign_next AS
 WITH gcl AS (
         SELECT DISTINCT ON (c.id) c.id, g.click_date, g.campaign_id AS cid
           FROM mk.person_clickid c
             JOIN public.prepass_gclid_campaign g ON g.gclid = c.gclid AND g.status = 'found'::text
          WHERE c.g
          ORDER BY c.id, g.click_date
        ), lk0 AS (
         SELECT m.match_key, m.label, m.segment,
                CASE m.platform WHEN 'meta'::text THEN 1 WHEN 'google'::text THEN 2 ELSE 3 END AS pr
           FROM public.prepass_campaign_map m
          WHERE m.status <> 'rejected'::text
        UNION ALL
         SELECT lower(regexp_replace(n.campaign_name, '[^a-zA-Z0-9]'::text, ''::text, 'g'::text)), m.label, m.segment, 4
           FROM ( SELECT DISTINCT meta_campaigns.campaign_id::text AS cid, meta_campaigns.campaign_name FROM public.meta_campaigns
                  UNION
                  SELECT DISTINCT google_campaigns.campaign_id::text, google_campaigns.campaign_name FROM public.google_campaigns) n
             JOIN public.prepass_campaign_map m ON m.match_key = n.cid AND m.status <> 'rejected'::text AND m.platform = ANY (ARRAY['meta'::text, 'google'::text])
          WHERE COALESCE(n.campaign_name, ''::text) <> ''::text
        ), lk AS (
         SELECT DISTINCT ON (lk0.match_key) lk0.match_key, lk0.label, lk0.segment
           FROM lk0
          ORDER BY lk0.match_key, lk0.pr, lk0.label
        ), v AS (
         SELECT COALESCE(( SELECT min(t.m) AS min
                   FROM ( SELECT date_trunc('month'::text, call_google.created_at)::date AS m, count(*) AS n
                           FROM public.call_google
                          WHERE length(regexp_replace(call_google.caller_phone_number, '\D'::text, ''::text, 'g'::text)) >= 10
                          GROUP BY (date_trunc('month'::text, call_google.created_at)::date)) t
                  WHERE t.n >= 100), CURRENT_DATE + 1) AS calls_from
        ), calls AS (
         SELECT "right"(regexp_replace(call_google.caller_phone_number, '\D'::text, ''::text, 'g'::text), 10) AS ph,
            call_google.campaign, call_google.created_at
           FROM public.call_google, v
          WHERE length(regexp_replace(call_google.caller_phone_number, '\D'::text, ''::text, 'g'::text)) >= 10
            AND call_google.created_at >= v.calls_from AND call_google.campaign IS NOT NULL
        ), firstc AS (
         SELECT DISTINCT ON (calls.ph) calls.ph, calls.campaign, calls.created_at AS first_call
           FROM calls
          ORDER BY calls.ph, calls.created_at
        ), pcall AS (
         SELECT DISTINCT ON (pp.id) pp.id, fc.first_call,
            lower(regexp_replace(fc.campaign, '[^a-zA-Z0-9]'::text, ''::text, 'g'::text)) AS cnm
           FROM firstc fc
             JOIN mk.mv_person_phone pp ON pp.phone10 = fc.ph
          ORDER BY pp.id, fc.first_call
        ), mc AS (
         SELECT DISTINCT ON (mv_meta_lead_match.person_id) mv_meta_lead_match.person_id, mv_meta_lead_match.cid, mv_meta_lead_match.lead_created_at
           FROM mk.mv_meta_lead_match
          WHERE mv_meta_lead_match.person_id IS NOT NULL
          ORDER BY mv_meta_lead_match.person_id, mv_meta_lead_match.lead_created_at
        ), en AS (
         SELECT DISTINCT ON ((q.marketo_person_id::text)) q.marketo_person_id::text AS pid,
            q.first_captured_at AS enroll_at,
            NULLIF(q.attribution ->> 'utm_campaign_id'::text, ''::text) AS ecid,
            lower(regexp_replace(COALESCE(NULLIF(q.attribution ->> 'utm_campaign_name'::text, ''::text), NULLIF(q.attribution ->> 'utm_campaign'::text, ''::text), ''::text), '[^a-zA-Z0-9]'::text, ''::text, 'g'::text)) AS enm
           FROM public.prepass_self_enrollment_attribution_queue q
          WHERE q.marketo_person_id IS NOT NULL AND q.attribution IS NOT NULL
            AND (q.attribution::text <> ALL (ARRAY['{}'::text, 'null'::text]))
            AND (NULLIF(q.attribution ->> 'utm_campaign_id'::text, ''::text) IS NOT NULL
                 OR COALESCE(NULLIF(q.attribution ->> 'utm_campaign_name'::text, ''::text), NULLIF(q.attribution ->> 'utm_campaign'::text, ''::text)) IS NOT NULL)
          ORDER BY (q.marketo_person_id::text), q.first_captured_at
        ), base AS (
         SELECT f.id, f.created_at, f.date_mql, f.date_sql, f.date_closed_won, f.channel,
            f.utm_campaign_id AS cid,
            lower(regexp_replace(COALESCE(f.utm_campaign, ''::text), '[^a-zA-Z0-9]'::text, ''::text, 'g'::text)) AS nm,
            NULLIF(f.utm_campaign, ''::text) AS utm_campaign,
            s.fleet_band,
            COALESCE((s.fleet_band = ANY (ARRAY['101-500'::text, '500+'::text])) OR s.vehicles >= 100::numeric AND s.vehicles <= 50000::numeric, false) AS fleet100
           FROM mk.mv_person_funnel f
             LEFT JOIN mk.mv_person_segments s USING (id)
        ), res AS (
         SELECT b.id, b.created_at, b.date_mql, b.date_sql, b.date_closed_won, b.channel, b.cid, b.nm, b.utm_campaign, b.fleet_band, b.fleet100,
            COALESCE(l1.label, l2.label) AS map_label,
            COALESCE(l1.segment, l2.segment) AS cseg,
            mc.lead_created_at AS meta_at, ml.label AS meta_label, ml.segment AS meta_seg,
            COALESCE(e1.label, e2.label) AS en_label, COALESCE(e1.segment, e2.segment) AS en_seg, en.enroll_at,
            pc.first_call, cl.label AS call_label, cl.segment AS call_seg,
            gcl.click_date AS gc_at, gl.label AS gc_label, gl.segment AS gc_seg
           FROM base b
             LEFT JOIN lk l1 ON l1.match_key = b.cid
             LEFT JOIN lk l2 ON b.nm <> ''::text AND l2.match_key = b.nm
             LEFT JOIN mc ON mc.person_id = b.id AND l1.label IS NULL AND l2.label IS NULL
             LEFT JOIN lk ml ON ml.match_key = mc.cid
             LEFT JOIN en ON en.pid = b.id::text AND l1.label IS NULL AND l2.label IS NULL
             LEFT JOIN lk e1 ON e1.match_key = en.ecid
             LEFT JOIN lk e2 ON en.enm <> ''::text AND e2.match_key = en.enm
             LEFT JOIN pcall pc ON pc.id = b.id AND l1.label IS NULL AND l2.label IS NULL
             LEFT JOIN lk cl ON cl.match_key = pc.cnm
             LEFT JOIN gcl ON gcl.id = b.id AND l1.label IS NULL AND l2.label IS NULL
             LEFT JOIN lk gl ON gl.match_key = gcl.cid
        ), seg0 AS (
         SELECT r.*, r.map_label IS NULL AND r.meta_label IS NOT NULL AND (r.date_closed_won IS NULL OR r.meta_at <= (r.date_closed_won + '1 day'::interval)) AS via_meta
           FROM res r
        ), seg1 AS (
         SELECT r.*, NOT r.via_meta AND r.map_label IS NULL AND r.en_label IS NOT NULL AND (r.date_closed_won IS NULL OR r.enroll_at <= (r.date_closed_won + '1 day'::interval)) AS via_enroll
           FROM seg0 r
        ), seg2 AS (
         SELECT r.*, NOT r.via_meta AND NOT r.via_enroll AND r.map_label IS NULL AND r.call_label IS NOT NULL AND r.first_call IS NOT NULL
                AND (r.date_closed_won IS NULL OR r.first_call <= (r.date_closed_won + '1 day'::interval) AND r.date_closed_won <= (r.first_call + '60 days'::interval)) AS via_call
           FROM seg1 r
        ), seg3 AS (
         SELECT r.*, NOT r.via_meta AND NOT r.via_enroll AND NOT r.via_call AND r.map_label IS NULL AND r.gc_label IS NOT NULL
                AND (r.date_closed_won IS NULL OR r.gc_at <= (r.date_closed_won + '1 day'::interval)) AS via_gclid
           FROM seg2 r
        ), fin AS (
         SELECT r.*,
            CASE WHEN r.via_meta THEN r.meta_seg WHEN r.via_enroll THEN r.en_seg WHEN r.via_call THEN r.call_seg WHEN r.via_gclid THEN r.gc_seg ELSE r.cseg END AS cs0,
            CASE WHEN r.via_meta THEN r.meta_label WHEN r.via_enroll THEN r.en_label WHEN r.via_call THEN r.call_label WHEN r.via_gclid THEN r.gc_label ELSE r.map_label END AS cl0
           FROM seg3 r
        )
 SELECT id, created_at, date_mql, date_sql, date_closed_won, channel, fleet_band, fleet100, via_call, via_meta, via_enroll,
    CASE WHEN COALESCE(cs0, ''::text) = ANY (ARRAY['SMB'::text, 'ABM'::text, 'FD360'::text]) THEN cs0 ELSE NULL::text END AS segment,
    COALESCE(cl0, utm_campaign, '(no campaign tag)'::text) AS label,
    cs0 AS cs,
    via_gclid
   FROM fin;

CREATE UNIQUE INDEX mv_person_assign_next_pk ON mk.mv_person_assign_next USING btree (id);
CREATE INDEX mv_person_assign_next_seg_idx ON mk.mv_person_assign_next USING btree (segment);
REVOKE ALL ON mk.mv_person_assign_next FROM PUBLIC, anon, authenticated;
GRANT SELECT ON mk.mv_person_assign_next TO service_role;

-- Compare before swapping (result on 2026-12-04, 309,749 rows in both, 0 duplicate ids):
--   ABM -> none 2,131 (Nov: 31 leads, 10 won)   ABM -> SMB 1,323 (Nov: 58 leads, 2 won)   ABM -> FD360 97
--   none -> SMB 34 (Intelligence LP, Intelligence P.Max calls, new calls)   none -> FD360 9 (Compliance)   other moves: 2 (new call data)
-- select coalesce(o.segment,'-') old_seg, coalesce(n.segment,'-') new_seg, count(*)
-- from mk.mv_person_assign o full join mk.mv_person_assign_next n using (id)
-- where coalesce(o.segment,'-') <> coalesce(n.segment,'-') group by 1,2 order by 3 desc;

------------------------------------------------------------------------------------------------------------------------
-- 3) prepass_v2_qa_swap_assign_unidentified_fleet100_20261204
------------------------------------------------------------------------------------------------------------------------
-- Swap, re-point the two base views by re-creating them with their unchanged text, rebuild mk.mv_ad_unidentified on the new
-- assignment (Meta placement sources count as a Meta UTM signal), add the 100+ fleet report, drop the old objects without CASCADE.
ALTER INDEX mk.mv_person_assign_pk RENAME TO mv_person_assign_old_pk;
ALTER INDEX mk.mv_person_assign_seg_idx RENAME TO mv_person_assign_old_seg_idx;
ALTER MATERIALIZED VIEW mk.mv_person_assign RENAME TO mv_person_assign_old;
ALTER MATERIALIZED VIEW mk.mv_person_assign_next RENAME TO mv_person_assign;
ALTER INDEX mk.mv_person_assign_next_pk RENAME TO mv_person_assign_pk;
ALTER INDEX mk.mv_person_assign_next_seg_idx RENAME TO mv_person_assign_seg_idx;
COMMENT ON MATERIALIZED VIEW mk.mv_person_assign IS 'One row per Marketo person: credited campaign (label) and segment. Segment = segment of the credited campaign only (SMB/ABM/FD360); no fleet-size override since 2026-12-04. Credit order: own campaign tag (ID, then name; platform campaign names are name keys), Meta lead form, enrollment capture, first Google ad call, Google click ID. fleet100 kept for prepass_v2_fleet100_daily.';

-- public.prepass_v2_campaign_monthly_base and public.prepass_v2_segment_daily_base were re-created with CREATE OR REPLACE VIEW using
-- their existing definitions unchanged (tables schema-qualified), so they now read the new mk.mv_person_assign. Their text is identical
-- to pg_get_viewdef before the change; see pg_get_viewdef('public.prepass_v2_campaign_monthly_base') for the full body.

CREATE MATERIALIZED VIEW mk.mv_ad_unidentified_next AS
 WITH qq AS (
         SELECT q.marketo_person_id AS id,
            min(q.first_captured_at) FILTER (WHERE COALESCE(q.attribution ->> 'gclid'::text, ''::text) <> ''::text) AS cap_g,
            min(q.first_captured_at) FILTER (WHERE COALESCE(q.attribution ->> 'fbclid'::text, ''::text) <> ''::text) AS cap_f
           FROM public.prepass_self_enrollment_attribution_queue q
          WHERE q.marketo_person_id IS NOT NULL
          GROUP BY q.marketo_person_id
        ), s AS (
         SELECT a.id, a.created_at, a.date_mql, a.date_sql, a.date_closed_won,
            COALESCE(c.g, false) OR qq.cap_g IS NOT NULL AND (a.date_closed_won IS NULL OR qq.cap_g <= (a.date_closed_won + '1 day'::interval)) AS g,
            COALESCE(c.f, false) OR qq.cap_f IS NOT NULL AND (a.date_closed_won IS NULL OR qq.cap_f <= (a.date_closed_won + '1 day'::interval)) AS f,
            lower(COALESCE(p.utm_source, ''::text)) = 'google'::text AND (lower(COALESCE(p.utm_medium, ''::text)) = ANY (ARRAY['cpc'::text, 'pmax'::text, 'performancemax'::text, 'search'::text, 'paid'::text, 'ppc'::text, 'paid_search'::text])) AS ug,
            lower(COALESCE(p.utm_source, ''::text)) = 'bing'::text AND (lower(COALESCE(p.utm_medium, ''::text)) = ANY (ARRAY['cpc'::text, 'search'::text, 'paid'::text, 'ppc'::text, 'paid_search'::text])) AS ub,
            lower(COALESCE(p.utm_source, ''::text)) ~ '^(facebook|fb|meta|instagram|ig|messenger|audience_network|threads)($|[_ -])'::text
              OR lower(COALESCE(p.utm_source, ''::text)) ~~ 'instagram%'::text OR p.lead_source = 'Facebook Lead Ads'::text AS um_meta,
            lower(COALESCE(p.utm_source, ''::text)) ~~ 'linkedin%'::text AS ul,
            p.lead_source = 'Advertisement'::text AS adv
           FROM mk.mv_person_assign a
             JOIN mk.person p ON p.id = a.id
             LEFT JOIN mk.person_clickid c ON c.id = a.id
             LEFT JOIN qq ON qq.id = a.id
          WHERE a.segment IS NULL
        )
 SELECT id, created_at, date_mql, date_sql, date_closed_won,
        CASE WHEN (g OR ug) AND (f OR um_meta) THEN 'Mixed'::text WHEN g OR ug THEN 'Google'::text WHEN f OR um_meta THEN 'Meta'::text
             WHEN ub THEN 'Bing'::text WHEN ul THEN 'LinkedIn'::text ELSE 'Unknown'::text END AS platform,
        CASE WHEN g OR f THEN 'click_id'::text WHEN ug OR ub OR um_meta OR ul THEN 'utm_source'::text ELSE 'lead_source_only'::text END AS signal,
        CASE WHEN g OR f THEN 'high'::text WHEN ug OR ub OR um_meta OR ul THEN 'medium'::text ELSE 'low'::text END AS confidence
   FROM s
  WHERE g OR f OR ug OR ub OR um_meta OR ul OR adv;

CREATE UNIQUE INDEX mv_ad_unidentified_next_id ON mk.mv_ad_unidentified_next USING btree (id);
CREATE INDEX mv_ad_unidentified_next_won ON mk.mv_ad_unidentified_next USING btree (date_closed_won);
ALTER INDEX mk.mv_ad_unidentified_id RENAME TO mv_ad_unidentified_old_id;
ALTER INDEX mk.mv_ad_unidentified_won RENAME TO mv_ad_unidentified_old_won;
ALTER MATERIALIZED VIEW mk.mv_ad_unidentified RENAME TO mv_ad_unidentified_old;
ALTER MATERIALIZED VIEW mk.mv_ad_unidentified_next RENAME TO mv_ad_unidentified;
ALTER INDEX mk.mv_ad_unidentified_next_id RENAME TO mv_ad_unidentified_id;
ALTER INDEX mk.mv_ad_unidentified_next_won RENAME TO mv_ad_unidentified_won;

-- public.prepass_v2_unidentified_daily was re-created with CREATE OR REPLACE VIEW using its existing definition unchanged.

-- 100+ fleet report (Dustin 2026-12-04): how many 100+ fleets came in and where they came from. Not a segment.
CREATE VIEW public.prepass_v2_fleet100_daily AS
 SELECT (a.created_at AT TIME ZONE 'UTC'::text)::date AS day,
    CASE WHEN a.segment IS NOT NULL THEN a.segment WHEN u.id IS NOT NULL THEN 'ADS_UNIDENTIFIED'::text ELSE 'NOT_FROM_ADS'::text END AS source_segment,
    CASE WHEN a.segment IS NOT NULL THEN a.label WHEN u.id IS NOT NULL THEN 'Ads, campaign not identified'::text ELSE COALESCE(a.channel, 'unknown'::text) END AS source,
    COALESCE(a.fleet_band, '100+ (vehicle count)'::text) AS fleet_band,
    count(*) AS leads, count(a.date_mql) AS mqls, count(a.date_sql) AS sqls, count(a.date_closed_won) AS closed_won
   FROM mk.mv_person_assign a
     LEFT JOIN mk.mv_ad_unidentified u ON u.id = a.id AND (u.confidence = ANY (ARRAY['high'::text, 'medium'::text]))
  WHERE a.fleet100
  GROUP BY 1, 2, 3, 4;
COMMENT ON VIEW public.prepass_v2_fleet100_daily IS 'People with a 100+ vehicle fleet, by the day they became a lead and where they came from (segment + campaign, unidentified ads, or a non-ad channel such as sales_outbound/event). mqls/sqls/closed_won = how many of those leads reached that stage so far (cohort counts). Not a segment: these people stay in the segment of the campaign that paid for them.';

REVOKE ALL ON mk.mv_person_assign, mk.mv_ad_unidentified FROM PUBLIC, anon, authenticated;
GRANT SELECT ON mk.mv_person_assign, mk.mv_ad_unidentified TO service_role;
REVOKE ALL ON public.prepass_v2_fleet100_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.prepass_v2_fleet100_daily TO service_role;

DROP MATERIALIZED VIEW mk.mv_ad_unidentified_old;
DROP MATERIALIZED VIEW mk.mv_person_assign_old;

------------------------------------------------------------------------------------------------------------------------
-- 4) Later the same day (Dustin: FD360 includes Compliance; FD360/Compliance sales close in HubSpot; show 100+ fleets by source)
------------------------------------------------------------------------------------------------------------------------
-- New Meta campaign with an "ABM |" prefix (not auto-mapped because it has no [ABM] tag).
insert into public.prepass_campaign_map (platform, match_key, label, segment, status, note)
values ('meta','120250561193750438','ABM | PrePass | MOF | AI Toll Insights Webinar | Traffic','ABM','approved','added 2026-12-04: new Meta traffic version of the ABM webinar campaign; no [ABM] tag so not auto-mapped')
on conflict (platform, match_key) do nothing;

-- Migration prepass_v2_fleet100_summary_20261204: ABM page panel.
CREATE OR REPLACE FUNCTION public.prepass_fleet100_summary(p_start date, p_end date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'mk'
 SET statement_timeout TO '30s'
AS $function$
  with f as (
    select source_segment as grp, source, sum(leads)::int leads, sum(mqls)::int mql, sum(sqls)::int sql, sum(closed_won)::int won
    from public.prepass_v2_fleet100_daily
    where day >= p_start and day <= p_end
    group by 1, 2
  ), g as (
    select grp, sum(leads)::int leads, sum(mql)::int mql, sum(sql)::int sql, sum(won)::int won from f group by grp
  )
  select jsonb_build_object(
    'window', jsonb_build_object('start', p_start, 'end', p_end),
    'totals', (select jsonb_build_object('leads', coalesce(sum(leads),0), 'mql', coalesce(sum(mql),0), 'sql', coalesce(sum(sql),0), 'won', coalesce(sum(won),0)) from g),
    'by_group', coalesce((select jsonb_agg(jsonb_build_object('group', grp, 'leads', leads, 'mql', mql, 'sql', sql, 'won', won) order by leads desc) from g), '[]'::jsonb),
    'top_sources', coalesce((select jsonb_agg(x order by (x->>'leads')::int desc) from (
        select jsonb_build_object('group', grp, 'source', source, 'leads', leads, 'sql', sql, 'won', won) x
        from f order by leads desc limit 8) s), '[]'::jsonb)
  );
$function$;
REVOKE ALL ON FUNCTION public.prepass_fleet100_summary(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepass_fleet100_summary(date, date) TO service_role;

-- Migration prepass_v2_data_status_note_fd360_compliance_20261204: the Hermes usage note, edited in place from pg_get_viewdef.
DO $$
DECLARE d text; n text;
BEGIN
  d := pg_get_viewdef('public.prepass_v2_data_status'::regclass, true);
  n := replace(d, 'FD360 closed won is not tracked in Marketo yet.',
    'FD360 includes the Compliance campaigns. FD360 and Compliance sales close in HubSpot, so FD360 closed won is not tracked in Marketo: report FD360 on leads, MQLs and cost per MQL, not cost per closed won. Fleet size does not change a segment; 100+ fleets are reported separately.');
  IF n = d THEN RAISE EXCEPTION 'note text not found; nothing changed'; END IF;
  EXECUTE 'CREATE OR REPLACE VIEW public.prepass_v2_data_status AS ' || n;
END $$;
