import { unstable_cache } from 'next/cache';
import { createServerSupabaseClient } from '@/lib/supabase-server';

export type AppDownloadPeriod = {
  extensionSpend: number;
  extensionClicks: number;
  extensionDownloads: number;
  campaignSpend: number;
  campaignClicks: number;
  campaignConversions: number;
  metaSpend: number;
  metaClicks: number;
  lpLeads: number;
  lpMqls: number;
  lpSqls: number;
  lpWon: number;
};

export type AppDownloads = { current: AppDownloadPeriod; previous: AppDownloadPeriod };

const num = (v: unknown) => Number(v ?? 0) || 0;
const nextDay = (d: string) => new Date(new Date(`${d}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);

async function allRows<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error || !data) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

async function period(start: string, end: string): Promise<AppDownloadPeriod> {
  const sb = createServerSupabaseClient();
  const endExcl = nextDay(end);
  const [ext, goog, meta, lp] = await Promise.all([
    allRows<Record<string, unknown>>((a, b) => sb.from('prepass_google_extensions').select('cost,clicks,conversions').eq('extension_type', 'MOBILE_APP').gte('date', start).lte('date', end).order('id').range(a, b)),
    allRows<Record<string, unknown>>((a, b) => sb.from('google_campaigns').select('cost,clicks,conversions').ilike('campaign_name', '%mobile app%').gte('date', start).lte('date', end).order('date').order('campaign_id').range(a, b)),
    allRows<Record<string, unknown>>((a, b) => sb.from('meta_campaigns').select('spend,clicks').ilike('campaign_name', '%mobile app%').gte('date', start).lte('date', end).order('date').order('campaign_id').range(a, b)),
    allRows<Record<string, unknown>>((a, b) => sb.from('leads_mobileapp').select('created_at,date_mql,date_sql,date_closed_won').or(`created_at.gte.${start},date_mql.gte.${start},date_sql.gte.${start},date_closed_won.gte.${start}`).order('uuid').range(a, b)),
  ]);
  const inWin = (v: unknown) => typeof v === 'string' && v >= start && v < endExcl;
  const sum = (rows: Record<string, unknown>[], k: string) => rows.reduce((s, r) => s + num(r[k]), 0);
  return {
    extensionSpend: sum(ext, 'cost'),
    extensionClicks: sum(ext, 'clicks'),
    extensionDownloads: sum(ext, 'conversions'),
    campaignSpend: sum(goog, 'cost'),
    campaignClicks: sum(goog, 'clicks'),
    campaignConversions: sum(goog, 'conversions'),
    metaSpend: sum(meta, 'spend'),
    metaClicks: sum(meta, 'clicks'),
    lpLeads: lp.filter((r) => inWin(r.created_at)).length,
    lpMqls: lp.filter((r) => inWin(r.date_mql)).length,
    lpSqls: lp.filter((r) => inWin(r.date_sql)).length,
    lpWon: lp.filter((r) => inWin(r.date_closed_won)).length,
  };
}

const load = unstable_cache(
  async (start: string, end: string, compStart: string, compEnd: string): Promise<AppDownloads> => {
    const [current, previous] = await Promise.all([period(start, end), period(compStart, compEnd)]);
    return { current, previous };
  },
  ['prepass-app-downloads-v1'],
  { revalidate: 1800 },
);

/** Mobile app download activity for the SMB tab: Google app extension and app campaign, Meta app retargeting, and people from the app landing page. */
export async function fetchPrepassAppDownloads(start: string, end: string, compStart: string, compEnd: string): Promise<AppDownloads | null> {
  try {
    return await load(start, end, compStart, compEnd);
  } catch {
    return null;
  }
}
