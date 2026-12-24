-- Precomputed Sales Overview results. The page reads prepass_sales_report(); a pg_cron tick keeps the preset ranges warm.
-- Undo: select cron.unschedule('prepass-sales-report-warm'); then drop the five functions and the table. The page falls back to the direct calls.
create table if not exists public.prepass_sales_report_cache (
  fn text not null,
  p_start date not null,
  p_end date not null,
  result jsonb not null,
  refresh_id bigint not null,
  computed_at timestamptz not null default now(),
  compute_ms integer,
  primary key (fn, p_start, p_end)
);
alter table public.prepass_sales_report_cache enable row level security;
revoke all on public.prepass_sales_report_cache from public, anon, authenticated;
grant select, insert, update, delete on public.prepass_sales_report_cache to service_role;

-- Results older than this are out of date: after the morning spend loads (13:30 UTC) and the first call import (17:15 UTC).
create or replace function public.prepass_sales_report_cutoff() returns timestamptz
language sql stable set search_path to 'pg_catalog' as $fn$
  select max(t) from (
    select ((d::date + c) at time zone 'UTC') t
    from generate_series((now() at time zone 'UTC')::date - 1, (now() at time zone 'UTC')::date, interval '1 day') d,
         (values (time '13:30'), (time '17:15')) v(c)) x
  where t <= now()
$fn$;

create or replace function public.prepass_sales_report_compute(p_fn text, p_start date, p_end date) returns jsonb
language plpgsql volatile security definer set search_path to 'pg_catalog', 'public' as $fn$
declare
  r jsonb; v_id bigint; t0 timestamptz := clock_timestamp();
begin
  if p_fn not in ('prepass_sales_overview','prepass_sales_yoy','prepass_conversion_paths','prepass_call_campaigns','prepass_opportunity_paths',
                  'prepass_opportunity_pipeline','prepass_stage_journey','prepass_enrollment_tracking','prepass_spend_vs_enrollment','prepass_email_touchpoints') then
    raise exception 'unknown report %', p_fn;
  end if;
  -- Read the refresh id first: if a refresh commits meanwhile, the row is marked old and is computed again.
  select coalesce(max(id), 0) into v_id from mk.refresh_log where status = 'ok';
  execute format('select public.%I($1, $2)::jsonb', p_fn) into r using p_start, p_end;
  if r is not null then
    insert into public.prepass_sales_report_cache (fn, p_start, p_end, result, refresh_id, computed_at, compute_ms)
    values (p_fn, p_start, p_end, r, v_id, t0, (extract(epoch from clock_timestamp() - t0) * 1000)::int)
    on conflict on constraint prepass_sales_report_cache_pkey do update
      set result = excluded.result, refresh_id = excluded.refresh_id, computed_at = excluded.computed_at, compute_ms = excluded.compute_ms;
  end if;
  return r;
end
$fn$;

-- Preset ranges the page offers (UTC dates, same rules as src/lib/date-utils.ts), most used first.
create or replace function public.prepass_sales_report_ranges() returns table (ord int, r_start date, r_end date)
language sql stable set search_path to 'pg_catalog' as $fn$
  with d as (select (now() at time zone 'UTC')::date t),
  r as (
    select 1 o, (date_trunc('month', t) - interval '11 months')::date s, t e from d              -- page default
    union all select 2, date_trunc('month', t)::date, t - 1 from d                                -- this month
    union all select 3, date_trunc('year', t)::date, t - 1 from d                                 -- this year
    union all select 4, (date_trunc('month', t) - interval '1 month')::date, (date_trunc('month', t) - interval '1 day')::date from d -- last month
    union all select 5, t - 30, t - 1 from d                                                      -- last 30 days
    union all select 6, (date_trunc('month', t) - interval '12 months')::date, (date_trunc('month', t) - interval '1 day')::date from d -- trailing 12
    union all select 7, t - 90, t - 1 from d                                                      -- last 90 days
    union all select 8, date_trunc('quarter', t)::date, t - 1 from d                              -- this quarter
    union all select 9, (date_trunc('quarter', t) - interval '3 months')::date, (date_trunc('quarter', t) - interval '1 day')::date from d) -- last quarter
  select min(o)::int, s, e from r where s <= e group by s, e
$fn$;

-- What the page calls. Preset ranges are served from the table while the tick renews them; other ranges are kept until the data changes.
create or replace function public.prepass_sales_report(p_fn text, p_start date, p_end date) returns jsonb
language plpgsql volatile security definer set search_path to 'pg_catalog', 'public' set statement_timeout to '55s' as $fn$
declare r jsonb;
begin
  select c.result into r from public.prepass_sales_report_cache c
  where c.fn = p_fn and c.p_start = prepass_sales_report.p_start and c.p_end = prepass_sales_report.p_end
    and ((c.computed_at > now() - interval '26 hours'
          and exists (select 1 from public.prepass_sales_report_ranges() g where g.r_start = c.p_start and g.r_end = c.p_end))
      or (c.refresh_id >= (select coalesce(max(id), 0) from mk.refresh_log where status = 'ok')
          and c.computed_at >= public.prepass_sales_report_cutoff()));
  if found then return r; end if;
  return public.prepass_sales_report_compute(p_fn, p_start, p_end);
end
$fn$;

-- Computes missing or out-of-date preset results, one after another, for up to about a minute per run.
create or replace function public.prepass_sales_report_tick(p_seconds int default 50) returns jsonb
language plpgsql volatile security definer set search_path to 'pg_catalog', 'public' as $fn$
declare
  t0 timestamptz := clock_timestamp(); x record; n int := 0; v_cut timestamptz := public.prepass_sales_report_cutoff();
begin
  if not pg_try_advisory_xact_lock(20261224, 1) then return jsonb_build_object('state', 'busy'); end if;
  delete from public.prepass_sales_report_cache where computed_at < now() - interval '3 days';
  for x in
    select f.fn, g.r_start, g.r_end
    from public.prepass_sales_report_ranges() g
    cross join unnest(array['prepass_sales_overview','prepass_sales_yoy','prepass_stage_journey','prepass_conversion_paths','prepass_call_campaigns',
      'prepass_opportunity_paths','prepass_opportunity_pipeline','prepass_spend_vs_enrollment','prepass_enrollment_tracking','prepass_email_touchpoints']) with ordinality f(fn, k)
    left join public.prepass_sales_report_cache c on c.fn = f.fn and c.p_start = g.r_start and c.p_end = g.r_end
    where c.fn is null or c.computed_at < v_cut
       or c.refresh_id < (select coalesce(max(id), 0) from mk.refresh_log where status = 'ok')
    order by (c.fn is not null), g.ord, f.k
  loop
    exit when clock_timestamp() - t0 > make_interval(secs => p_seconds);
    perform public.prepass_sales_report_compute(x.fn, x.r_start, x.r_end);
    n := n + 1;
  end loop;
  return jsonb_build_object('state', 'ok', 'computed', n, 'seconds', round(extract(epoch from clock_timestamp() - t0)));
end
$fn$;

revoke all on function public.prepass_sales_report_cutoff() from public, anon, authenticated;
revoke all on function public.prepass_sales_report_ranges() from public, anon, authenticated;
revoke all on function public.prepass_sales_report_compute(text, date, date) from public, anon, authenticated;
revoke all on function public.prepass_sales_report(text, date, date) from public, anon, authenticated;
revoke all on function public.prepass_sales_report_tick(int) from public, anon, authenticated;
grant execute on function public.prepass_sales_report(text, date, date) to service_role;

select cron.schedule('prepass-sales-report-warm', '*/2 * * * *', $$select public.prepass_sales_report_tick()$$);
