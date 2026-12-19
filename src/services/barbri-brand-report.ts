import { aggregate, BRANDS, BRAND_PLATFORMS, PLATFORM_LABELS, pendingAccess, calendarWindow, classifyProduct, PRODUCTS, resolveFilters, type Brand, type Filters, type Metrics, type Platform, type ProviderRow, type Search } from './barbri-brand-core.ts';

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
  products: Breakdown[]; campaigns: (Breakdown & { id: string })[]; daily: { date: string; spend: number | null; metrics: Metrics }[];
};
export type BrandDashboard = {
  brand: Brand; filters: Filters; filterTimezone: string | null; providers: ProviderReport[];
  outside: { platform: Platform; currency: string | null; current: Metrics | null; previous: Metrics | null; campaigns: (Breakdown & { id: string })[] }[];
  pacing: {
    budget: number | null; budgetError: boolean; spend: number | null; projected: number | null; currency: string | null;
    requiredDaily: number | null; dailySpend7: number | null; excludedPlatforms: string[]; includedPlatforms: string[];
    window: ReturnType<typeof calendarWindow>; last7Window: { start: string; end: string };
  };
};

export async function buildBrandDashboard(brand: Brand, search: Search, repo: Repository, now = new Date()): Promise<BrandDashboard> {
  const metadata = await Promise.all(BRAND_PLATFORMS[brand].map(async platform => {
    if (pendingAccess(brand, platform)) return { platform, row: null, failed: false };
    try { return { platform, row: await repo.metadata(platform), failed: false }; }
    catch { return { platform, row: null, failed: true }; }
  }));
  // Use the lagging account calendar for defaults, budget month and both pacing
  // windows, including when different account timezones straddle a month boundary.
  const calendars = metadata.flatMap(({ row }) => {
    try { return row?.timezone ? [{ ...calendarWindow(now, row.timezone), timezone: row.timezone }] : []; }
    catch { return []; }
  });
  const calendar = calendars.sort((a, b) => a.end.localeCompare(b.end))[0];
  const filterTimezone = calendar?.timezone ?? null;
  const month = calendarWindow(now, filterTimezone ?? 'UTC');
  const filters = resolveFilters(search, filterTimezone ?? 'UTC', now);
  const cutoff = new Date(`${month.end}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 1);
  const completedWindow = { ...month, end: cutoff.toISOString().slice(0, 10), elapsed: month.elapsed - 1 };
  const rollingStart = new Date(cutoff); rollingStart.setUTCDate(rollingStart.getUTCDate() - 6);
  const last7Window = { start: rollingStart.toISOString().slice(0, 10), end: completedWindow.end };
  const rolling = new Map<Platform, Metrics>();
  const outsideByPlatform = new Map<Platform, BrandDashboard['outside'][number]>();
  const providers = await Promise.all(metadata.map(async ({ platform, row, failed }): Promise<ProviderReport> => {
    const empty: ProviderReport = { platform, status: failed ? 'error' : 'unavailable', message: failed ? 'Source could not be read. No partial totals are shown.' : 'Unavailable — no verified source rows. Access or ingestion is pending.', currency: null, timezone: null, updatedAt: null, current: null, previous: null, pacing: null, pacingWindow: null, products: [], campaigns: [], daily: [] };
    if (!row) return { ...empty, message: pendingAccess(brand, platform) ?? empty.message };
    try {
      if (!row.currency || !row.timezone) throw new Error('Missing source metadata');
      const pacingWindow = completedWindow;
      const read = (start: string, end: string) => start <= end ? repo.rows(platform, start, end) : Promise.resolve([]);
      const [rawCurrent, rawPrevious, rawPacing, rawLast7] = await Promise.all([
        read(filters.start, filters.end),
        read(filters.comp_start, filters.comp_end),
        read(pacingWindow.start, pacingWindow.end),
        read(last7Window.start, last7Window.end),
      ]);
      const all = [...rawCurrent, ...rawPrevious, ...rawPacing, ...rawLast7];
      if (all.some(r => r.currency !== row.currency || r.timezone !== row.timezone || r.account_id !== row.account_id)) throw new Error('Mixed source units');
      const isOutside = (r: ProviderRow) => brand === 'barreview' && (
        (platform === 'meta' && /FT_Leads/i.test(r.campaign_name)) ||
        (platform === 'linkedin' && /SME[\s_-]*firms|Government[\s_-]*(?:and|&)[\s_-]*Enterprise/i.test(r.campaign_name))
      );
      const [current, previous, pacing, last7] = [rawCurrent, rawPrevious, rawPacing, rawLast7].map(rows => rows.filter(r => !isOutside(r)));
      const summarize = (rows: ProviderRow[]) => aggregate(rows, { trackedLeads: brand === 'cls' && platform === 'meta' });
      const breakdown = (key: (r: ProviderRow) => string, names: string[]): Breakdown[] => names.map(name => ({ name, current: summarize(current.filter(r => key(r) === name)), previous: summarize(previous.filter(r => key(r) === name)) }));
      const campaignKey = (r: ProviderRow) => `${r.account_id} / ${r.campaign_id}`;
      const campaigns = (currentRows: ProviderRow[], previousRows: ProviderRow[]): ProviderReport['campaigns'] => {
        const ids = [...new Set([...currentRows, ...previousRows].map(campaignKey))];
        const names = new Map([...previousRows, ...currentRows].map(r => [campaignKey(r), r.campaign_name]));
        return ids.map(id => ({ id, name: names.get(id) || 'Unnamed campaign', current: summarize(currentRows.filter(r => campaignKey(r) === id)), previous: summarize(previousRows.filter(r => campaignKey(r) === id)) }))
          .sort((a, b) => (b.current.spend ?? -Infinity) - (a.current.spend ?? -Infinity) || a.id.localeCompare(b.id));
      };
      const outsideCurrent = rawCurrent.filter(isOutside);
      const outsidePrevious = rawPrevious.filter(isOutside);
      if (outsideCurrent.length || outsidePrevious.length) outsideByPlatform.set(platform, { platform, currency: row.currency, current: summarize(outsideCurrent), previous: summarize(outsidePrevious), campaigns: campaigns(outsideCurrent, outsidePrevious) });
      // A source containing only excluded campaigns verifies zero in-scope spend;
      // a wholly empty source window remains unknown rather than invented zero.
      const inScope = (rows: ProviderRow[], raw: ProviderRow[]) => ({ ...summarize(rows), ...(!rows.length && raw.length ? { spend: 0 } : {}) });
      rolling.set(platform, inScope(last7, rawLast7));
      return {
        ...empty, status: current.length ? 'available' : 'no_data', message: current.length ? 'Verified provider rows. Custom periods may include incomplete days.' : 'No rows for the selected period — delivery is not verified as zero.', currency: row.currency, timezone: row.timezone,
        updatedAt: all.map(r => r.updated_at).filter(Boolean).sort().at(-1) ?? row.updated_at,
        current: inScope(current, rawCurrent), previous: inScope(previous, rawPrevious), pacing: { ...inScope(pacing, rawPacing), ...(pacingWindow.elapsed === 0 ? { spend: 0 } : {}) }, pacingWindow,
        products: brand === 'cls' ? breakdown(r => classifyProduct(r.product), [...PRODUCTS]) : [],
        campaigns: campaigns(current, previous),
        daily: [...new Set(current.map(r => r.date))].sort().map(date => { const metrics = summarize(current.filter(r => r.date === date)); return { date, spend: metrics.spend, metrics }; }),
      };
    } catch { return { ...empty, message: 'Source could not be read completely or has inconsistent account/currency/timezone. No partial totals are shown.', status: 'error' }; }
  }));
  let budget: number | null = null;
  let budgetError = false;
  try { budget = await repo.budget(BRANDS.find(b => b.key === brand)!.id, month.start); }
  catch { budgetError = true; }
  const included = providers.filter(p => p.pacing?.spend !== null && p.pacing?.spend !== undefined);
  // Sources may be partial, units may not: never add unlike currencies together.
  const compatible = included.length > 0 && new Set(included.map(p => p.currency)).size === 1;
  const spend = compatible ? included.reduce((sum, p) => sum + p.pacing!.spend!, 0) : null;
  const rollingComplete = compatible && included.every(p => rolling.get(p.platform)?.spend !== null && rolling.get(p.platform)?.spend !== undefined);
  const dailySpend7 = rollingComplete ? included.reduce((sum, p) => sum + rolling.get(p.platform)!.spend!, 0) / 7 : null;
  const remaining = completedWindow.days - completedWindow.elapsed;
  const projected = spend !== null && dailySpend7 !== null ? spend + dailySpend7 * remaining : null;
  const requiredDaily = budget !== null && spend !== null ? (budget - spend) / remaining : null;
  const label = (platform: Platform) => platform === 'reddit' ? 'Reddit' : PLATFORM_LABELS[platform];
  const includedPlatforms = compatible ? included.map(p => label(p.platform)) : [];
  const excludedPlatforms = providers.filter(p => !compatible || !included.includes(p)).map(p => label(p.platform));
  if (brand === 'pe') excludedPlatforms.push('Strafford Webinars');
  const outside = BRAND_PLATFORMS[brand].flatMap(platform => outsideByPlatform.has(platform) && (filters.channel === 'all' || filters.channel === platform) ? [outsideByPlatform.get(platform)!] : []);
  return { brand, filters, filterTimezone, providers: providers.filter(p => filters.channel === 'all' || filters.channel === p.platform), outside, pacing: { budget, budgetError, spend, projected, requiredDaily, dailySpend7, currency: compatible ? included[0].currency : null, includedPlatforms, excludedPlatforms, window: completedWindow, last7Window } };
}
