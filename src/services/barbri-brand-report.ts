import { aggregate, BRANDS, BRAND_PLATFORMS, pendingAccess, calendarWindow, classifyProduct, PRODUCTS, resolveFilters, type Brand, type Filters, type Metrics, type Platform, type ProviderRow, type Search } from './barbri-brand-core.ts';

export type Repository = {
  metadata(platform: Platform): Promise<ProviderRow | null>;
  rows(platform: Platform, start: string, end: string): Promise<ProviderRow[]>;
  budget(clientId: string, monthStart: string): Promise<number | null>;
};
type Breakdown = { name: string; current: Metrics; previous: Metrics };
export type ProviderReport = {
  platform: Platform; status: 'available' | 'no_data' | 'unavailable' | 'error'; message: string;
  currency: string | null; timezone: string | null; updatedAt: string | null;
  current: Metrics | null; previous: Metrics | null; pacing: Metrics | null;
  pacingWindow: ReturnType<typeof calendarWindow> | null;
  products: Breakdown[]; campaigns: Breakdown[]; daily: { date: string; spend: number | null }[];
};
export type BrandDashboard = { brand: Brand; filters: Filters; filterTimezone: string | null; providers: ProviderReport[]; pacing: { budget: number | null; budgetError: boolean; spend: number | null; projected: number | null; currency: string | null } };

export async function buildBrandDashboard(brand: Brand, search: Search, repo: Repository, now = new Date()): Promise<BrandDashboard> {
  const metadata = await Promise.all(BRAND_PLATFORMS[brand].map(async platform => {
    if (pendingAccess(brand, platform)) return { platform, row: null, failed: false };
    try { return { platform, row: await repo.metadata(platform), failed: false }; }
    catch { return { platform, row: null, failed: true }; }
  }));
  const requested = search.channel;
  const filterTimezone = metadata.find(m => m.row && (requested === undefined || requested === 'all' || m.platform === requested))?.row?.timezone ?? null;
  // With no account metadata the filters are still usable, but no metrics are fabricated.
  const filters = resolveFilters(search, filterTimezone ?? 'UTC', now);
  // Every provider uses the same conservative date cutoff: yesterday in the
  // lagging account calendar. Today's partial Google delivery must not skew
  // projections against Meta/LinkedIn collectors that only load completed days.
  const calendars = metadata.flatMap(({ row }) => {
    try { return row?.timezone ? [calendarWindow(now, row.timezone)] : []; }
    catch { return []; }
  });
  const month = calendars.sort((a, b) => a.end.localeCompare(b.end))[0] ?? calendarWindow(now, 'UTC');
  const cutoff = new Date(`${month.end}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 1);
  const completedWindow = { ...month, end: cutoff.toISOString().slice(0, 10), elapsed: month.elapsed - 1 };
  const providers = await Promise.all(metadata.map(async ({ platform, row, failed }): Promise<ProviderReport> => {
    const empty: ProviderReport = { platform, status: failed ? 'error' : 'unavailable', message: failed ? 'Source could not be read. No partial totals are shown.' : 'Unavailable — no verified source rows. Access or ingestion is pending.', currency: null, timezone: null, updatedAt: null, current: null, previous: null, pacing: null, pacingWindow: null, products: [], campaigns: [], daily: [] };
    if (!row) return { ...empty, message: pendingAccess(brand, platform) ?? empty.message };
    try {
      if (!row.currency || !row.timezone) throw new Error('Missing source metadata');
      const pacingWindow = completedWindow;
      const [current, previous, pacing] = await Promise.all([
        repo.rows(platform, filters.start, filters.end),
        repo.rows(platform, filters.comp_start, filters.comp_end),
        pacingWindow.elapsed > 0 ? repo.rows(platform, pacingWindow.start, pacingWindow.end) : Promise.resolve([]),
      ]);
      const all = [...current, ...previous, ...pacing];
      if (all.some(r => r.currency !== row.currency || r.timezone !== row.timezone)) throw new Error('Mixed source units');
      const summarize = (rows: ProviderRow[]) => aggregate(rows, { trackedLeads: brand === 'cls' && platform === 'meta' });
      const breakdown = (key: (r: ProviderRow) => string, names: string[]): Breakdown[] => names.map(name => ({ name, current: summarize(current.filter(r => key(r) === name)), previous: summarize(previous.filter(r => key(r) === name)) }));
      const campaignKey = (r: ProviderRow) => `${r.account_id} / ${r.campaign_id}`;
      const campaignIds = [...new Set([...current, ...previous].map(campaignKey))];
      const campaignNames = new Map([...previous, ...current].map(r => [campaignKey(r), r.campaign_name]));
      return {
        ...empty, status: current.length ? 'available' : 'no_data', message: current.length ? 'Verified provider rows. Current day may be incomplete.' : 'No rows for the selected period — delivery is not verified as zero.', currency: row.currency, timezone: row.timezone,
        updatedAt: all.map(r => r.updated_at).filter(Boolean).sort().at(-1) ?? row.updated_at,
        current: summarize(current), previous: summarize(previous), pacing: summarize(pacing), pacingWindow,
        products: brand === 'cls' ? breakdown(r => classifyProduct(r.product), [...PRODUCTS]) : [],
        campaigns: breakdown(campaignKey, campaignIds).map((c, i) => ({ ...c, name: `${campaignNames.get(campaignIds[i]) || 'Unnamed campaign'} (${campaignIds[i]})` })),
        daily: [...new Set(current.map(r => r.date))].sort().map(date => ({ date, spend: aggregate(current.filter(r => r.date === date)).spend })),
      };
    } catch { return { ...empty, message: 'Source could not be read completely or has inconsistent currency/timezone. No partial totals are shown.', status: 'error' }; }
  }));
  let budget: number | null = null;
  let budgetError = false;
  try { budget = await repo.budget(BRANDS.find(b => b.key === brand)!.id, calendarWindow(now, filterTimezone ?? 'UTC').start); }
  catch { budgetError = true; }
  // No silently partial all-platform budget pacing, even if a platform is optional.
  const complete = providers.every(p => p.pacing?.spend !== null && p.pacing?.spend !== undefined) && new Set(providers.map(p => p.currency)).size === 1;
  const spend = complete ? providers.reduce((sum, p) => sum + p.pacing!.spend!, 0) : null;
  const projected = complete ? providers.reduce((sum, p) => sum + p.pacing!.spend! / p.pacingWindow!.elapsed * p.pacingWindow!.days, 0) : null;
  return { brand, filters, filterTimezone, providers: providers.filter(p => filters.channel === 'all' || filters.channel === p.platform), pacing: { budget, budgetError, spend, projected, currency: complete ? providers[0].currency : null } };
}
