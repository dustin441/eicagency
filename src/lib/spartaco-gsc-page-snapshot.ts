import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});
export const gscPageSnapshotSchema = z.object({
  source: z.literal('gsc_search_analytics'), dataState: z.literal('final'),
  dimensions: z.tuple([z.literal('date'), z.literal('page')]),
  searchType: z.literal('web'), aggregationType: z.literal('byPage'),
  property: z.string().min(1), brand: z.string().min(1),
  startDate: date, endDate: date, pageUrls: z.array(z.string().url()).min(1),
  windows: z.object({ beforeStart: date, beforeEnd: date, campaignStart: date, campaignEnd: date, afterStart: date, afterEnd: date }).strict(),
  fetchedAt: z.string().datetime(), receipt: z.string().min(1), complete: z.literal(true),
  rows: z.array(z.object({
    date, page: z.string().url(), clicks: z.number().int().nonnegative(),
    impressions: z.number().int().positive(), position: z.number().finite().min(1),
  }).strict()).max(25000),
}).strict();
export type GscPageMetricsSnapshot = z.infer<typeof gscPageSnapshotSchema>;
type Scope = {
  brand: string; beforeStart: string; beforeEnd: string; campaignStart: string;
  campaignEnd: string; afterStart: string; afterEnd: string;
  gscPageUrls?: string[]; gscPageMetricsSnapshot?: GscPageMetricsSnapshot | unknown;
};
/** Exact completed native page/day scope; sparse absent days mean no returned observations. */
export function validateGscPageSnapshot(config: Scope): void {
  if (config.gscPageMetricsSnapshot === undefined) return;
  const s = gscPageSnapshotSchema.parse(config.gscPageMetricsSnapshot);
  const urls = config.gscPageUrls ?? [];
  const seen = new Set<string>();
  if (Object.entries(s.windows).some(([key, value]) => config[key as keyof Scope] !== value)) {
    throw new Error('Invalid private GSC page snapshot windows');
  }
  if (s.brand !== config.brand || s.startDate !== config.beforeStart || s.endDate !== config.afterEnd ||
      s.pageUrls.length !== urls.length || new Set(s.pageUrls).size !== urls.length ||
      !s.pageUrls.every(url => urls.includes(url)) || s.fetchedAt.slice(0, 10) <= s.endDate) {
    throw new Error('Invalid private GSC page snapshot scope');
  }
  for (const url of urls) {
    const u = new URL(url);
    if (s.property.startsWith('sc-domain:') ?
      !(u.hostname === s.property.slice(10) || u.hostname.endsWith(`.${s.property.slice(10)}`)) :
      !url.startsWith(s.property)) throw new Error('Invalid GSC property scope');
  }
  for (const row of s.rows) {
    const key = JSON.stringify([row.date, row.page]);
    if (!urls.includes(row.page) || ![[config.beforeStart, config.beforeEnd], [config.campaignStart, config.campaignEnd], [config.afterStart, config.afterEnd]].some(([a, b]) => row.date >= a && row.date <= b) ||
        row.clicks > row.impressions || seen.has(key)) throw new Error('Invalid private GSC page snapshot row');
    seen.add(key);
  }
}
/** Deliberately excludes keyword counts: page and query observations are not additive. */
export function pageMetrics(config: Scope, start: string, end: string) {
  validateGscPageSnapshot(config);
  if (config.gscPageMetricsSnapshot === undefined) return null;
  const s = config.gscPageMetricsSnapshot as GscPageMetricsSnapshot;
  const rows = s.rows.filter(row => row.date >= start && row.date <= end);
  const clicks = rows.reduce((n, row) => n + row.clicks, 0);
  const impressions = rows.reduce((n, row) => n + row.impressions, 0);
  return { gsc_clicks: clicks, gsc_impressions: impressions, gsc_ctr: impressions ? clicks / impressions : 0,
    gsc_avg_position: impressions ? rows.reduce((n, row) => n + row.position * row.impressions, 0) / impressions : 0 };
}
