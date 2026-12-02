-- Ad closes we can tell came from ads (Google/Meta click ID, paid UTM source) but cannot tie to a campaign or segment.
-- Source: mk.mv_ad_unidentified (people with no segment credit and an ad signal). High = click ID, medium = paid UTM source.
-- "possible" = lead source says Advertisement and nothing else: shown separately, never added to the ad totals.
-- A person with both Google and Meta signals is platform 'Mixed': counted in the total, in neither the Google nor the Meta row.
create or replace function public.prepass_unidentified_ads(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, mk, pg_catalog
as $$
declare
  v_end timestamptz := (p_end + 1)::timestamptz;
  v_res jsonb;
begin
  with u as (select * from mk.mv_ad_unidentified where confidence in ('high', 'medium')),
  by_p as (
    select platform,
           count(*) filter (where created_at >= p_start and created_at < v_end) as leads,
           count(*) filter (where created_at >= p_start and created_at < v_end and date_mql is not null) as c_mql,
           count(*) filter (where created_at >= p_start and created_at < v_end and date_sql is not null) as c_sql,
           count(*) filter (where created_at >= p_start and created_at < v_end and date_closed_won is not null) as c_won,
           count(*) filter (where date_mql >= p_start and date_mql < v_end) as e_mql,
           count(*) filter (where date_sql >= p_start and date_sql < v_end) as e_sql,
           count(*) filter (where date_closed_won >= p_start and date_closed_won < v_end) as e_won
    from u group by platform
  )
  select jsonb_build_object(
    'window', jsonb_build_object('start', p_start, 'end', p_end),
    'totals', (select jsonb_build_object('leads', coalesce(sum(leads), 0), 'c_mql', coalesce(sum(c_mql), 0), 'c_sql', coalesce(sum(c_sql), 0), 'c_won', coalesce(sum(c_won), 0),
                      'e_mql', coalesce(sum(e_mql), 0), 'e_sql', coalesce(sum(e_sql), 0), 'e_won', coalesce(sum(e_won), 0)) from by_p),
    'by_platform', coalesce((select jsonb_agg(to_jsonb(b) order by b.platform) from by_p b), '[]'::jsonb),
    'possible', (select jsonb_build_object(
                   'e_won', count(*) filter (where date_closed_won >= p_start and date_closed_won < v_end),
                   'c_won', count(*) filter (where created_at >= p_start and created_at < v_end and date_closed_won is not null))
                 from mk.mv_ad_unidentified where confidence = 'low')
  ) into v_res;
  return v_res;
end $$;

revoke all on function public.prepass_unidentified_ads(date, date) from public, anon, authenticated;
grant execute on function public.prepass_unidentified_ads(date, date) to service_role;
