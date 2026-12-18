// Pure BARBRI provider contract. Dates are provider-account-local, never UTC-converted.
export const BRANDS = [
  { key: 'barreview', id: 'barbri-barreview', name: 'BARBRI · Bar Review' },
  { key: 'adaptibar', id: 'barbri-adaptibar', name: 'AdaptiBar' },
  { key: 'pe', id: 'barbri-pe', name: 'BARBRI Professional Education' },
  { key: 'cls', id: 'barbri-cls', name: 'CLS by BARBRI' },
  { key: 'criticalpass', id: 'barbri-criticalpass', name: 'Critical Pass' },
  { key: 'powerscore', id: 'barbri-powerscore', name: 'PowerScore' },
] as const;
export type Brand = typeof BRANDS[number]['key'];
export const PLATFORMS = ['google', 'meta', 'reddit', 'linkedin'] as const;
export type Platform = typeof PLATFORMS[number];
export const BRAND_PLATFORMS: Record<Brand, readonly Platform[]> = {
  barreview: ['google', 'meta', 'reddit', 'linkedin'],
  adaptibar: ['google', 'meta', 'reddit'],
  pe: ['google', 'meta', 'linkedin'],
  cls: ['google', 'meta', 'linkedin'],
  criticalpass: ['google'],
  powerscore: ['google', 'meta'],
};
export function pendingAccess(brand: Brand, platform: Platform): string | null {
  if (platform === 'reddit') return 'Reddit Ads authorization is missing. No managed credential is available.';
  if (brand === 'adaptibar' && platform === 'meta') return 'Meta account act_2183126281912258 is not accessible with the available authorization.';
  return null;
}
export const PLATFORM_LABELS: Record<Platform, string> = { google: 'Google Ads', meta: 'Meta Ads', reddit: 'Reddit Ads', linkedin: 'LinkedIn Ads' };
export const FIELDS = ['spend', 'impressions', 'clicks', 'purchases', 'purchase_value', 'leads', 'checkouts', 'conversion_value', 'conversions'] as const;
type Field = typeof FIELDS[number];
export type Metrics = Record<Field | 'roas' | 'cpp' | 'cpl' | 'cpa' | 'cost_checkout', number | null>;
export type Metric = keyof Metrics;
export type ProviderRow = Record<Field, number | null> & { date: string; campaign_id: string; campaign_name: string; account_id: string; currency: string; timezone: string; product: string; updated_at: string };
export const METRIC_LABELS: Record<Metric, string> = { spend: 'Spend', impressions: 'Impressions', clicks: 'Clicks', purchases: 'Purchases', purchase_value: 'Purchase revenue', leads: 'Leads', checkouts: 'Checkouts', conversion_value: 'Conversion value', conversions: 'Conversions', roas: 'ROAS', cpp: 'Cost / purchase', cpl: 'Cost / lead', cpa: 'Cost / conversion', cost_checkout: 'Cost / checkout' };
export function aggregate(rows: ProviderRow[], options: { trackedLeads?: boolean } = {}): Metrics {
  const sums = Object.fromEntries(FIELDS.map(field => [field, rows.length && rows.every(r => r[field] !== null && r[field] !== undefined && Number.isFinite(Number(r[field]))) ? rows.reduce((n, r) => n + Number(r[field]), 0) : null])) as Record<Field, number | null>;
  const ratio = (a: number | null, b: number | null) => a !== null && b !== null && b > 0 ? a / b : null;
  // CLS Meta's collector deliberately stores null on non-lead objectives.
  // Non-null (including zero) identifies an exact, configured lead event.
  const trackedRows = rows.filter(r => r.leads !== null && r.leads !== undefined);
  const tracked = options.trackedLeads ? aggregate(trackedRows) : null;
  if (tracked) {
    const identity = (r: ProviderRow) => `${r.account_id}/${r.campaign_id}`;
    const knownLeadCampaigns = new Set(trackedRows.map(identity));
    // The persisted schema has no lead-event marker. Names are only a fail-closed
    // guard for missing mappings, never a substitute for the exact source event.
    const unmapped = rows.some(r => (knownLeadCampaigns.has(identity(r)) || /(?:^|[-_\s])leads?(?:$|[-_\s])/i.test(r.campaign_name)) && (r.leads === null || r.leads === undefined));
    sums.leads = unmapped ? null : tracked.leads;
  }
  return { ...sums, roas: ratio(sums.purchase_value, sums.spend), cpp: ratio(sums.spend, sums.purchases), cpl: ratio(tracked ? tracked.spend : sums.spend, sums.leads), cpa: ratio(sums.spend, sums.conversions), cost_checkout: ratio(sums.spend, sums.checkouts) };
}
export function metricsForBrand(brand: Brand, platform: Platform): Metric[] {
  switch (brand) {
    case 'barreview': return ['spend', 'purchase_value', 'roas'];
    case 'adaptibar': return platform === 'meta' ? ['spend', 'checkouts', 'cost_checkout'] : ['spend', 'conversion_value'];
    case 'pe': return ['spend', 'purchases', 'cpp'];
    case 'cls': return platform === 'meta' ? ['spend', 'leads', 'cpl', 'purchases'] : ['spend', 'leads', 'cpl'];
    case 'criticalpass': return ['spend', 'conversions', 'cpa', 'conversion_value'];
    case 'powerscore': return ['spend', 'purchases', 'cpp', 'roas'];
  }
}
export const PRODUCTS = ['Paralegal', 'Legal Nurse', 'Advanced Paralegal', 'Other'] as const;
export function classifyProduct(value: string | null): typeof PRODUCTS[number] {
  return PRODUCTS.find(product => product.toLowerCase() === value?.trim().toLowerCase()) ?? 'Other';
}
export type Filters = { start: string; end: string; comp_start: string; comp_end: string; channel: 'all' | Platform };
export type Search = Record<string, string | string[] | undefined>;
const iso = (date: Date) => date.toISOString().slice(0, 10);
export function calendarWindow(now: Date, timezone: string) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const [year, month, day] = today.split('-').map(Number);
  return { start: `${today.slice(0, 7)}-01`, end: today, days: new Date(Date.UTC(year, month, 0)).getUTCDate(), elapsed: day };
}
export function resolveFilters(search: Search, timezone: string, now = new Date()): Filters {
  const month = calendarWindow(now, timezone);
  const prevEnd = new Date(`${month.start}T00:00:00Z`); prevEnd.setUTCDate(0);
  const prevStart = new Date(prevEnd); prevStart.setUTCDate(1);
  const completedEnd = new Date(`${month.end}T00:00:00Z`); completedEnd.setUTCDate(completedEnd.getUTCDate() - 1);
  const comparisonEnd = new Date(prevStart); comparisonEnd.setUTCDate(Math.min(month.elapsed - 1, prevEnd.getUTCDate()));
  const get = (key: string, fallback: string) => {
    const raw = search[key];
    if (Array.isArray(raw)) throw new Error('Invalid filter parameters');
    return raw || fallback;
  };
  const filters = { start: get('start', month.start), end: get('end', iso(completedEnd)), comp_start: get('comp_start', iso(prevStart)), comp_end: get('comp_end', iso(comparisonEnd)), channel: get('channel', 'all') };
  for (const date of [filters.start, filters.end, filters.comp_start, filters.comp_end]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || iso(new Date(date)) !== date) throw new Error('Invalid date filters');
  }
  // A default first-of-month window is intentionally empty, never today's partial delivery.
  const emptyCurrent = month.elapsed === 1 && !search.start && !search.end;
  const emptyPrevious = month.elapsed === 1 && !search.comp_start && !search.comp_end;
  if ((!emptyCurrent && filters.start > filters.end) || (!emptyPrevious && filters.comp_start > filters.comp_end) || !['all', ...PLATFORMS].includes(filters.channel)) throw new Error('Invalid filter parameters');
  return filters as Filters;
}
export async function fetchAllPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, size = 1000): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await read(from, from + size - 1);
    if (error || !data) throw new Error('Unable to load complete provider data');
    rows.push(...data);
    if (data.length < size) return rows;
  }
}
