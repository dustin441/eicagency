import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

// Use the real loader and social functions with synthetic, in-memory warehouse rows.
const source = readFileSync(new URL('../src/services/spartaco-product-wrapups.ts', import.meta.url), 'utf8');
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
const config = {
  slug: 'synthetic-social', brand: 'Huskie', product: 'Synthetic', parentProduct: 'Synthetic',
  campaignNames: ['Synthetic campaign'], sourceMediumPagePaths: ['/synthetic'],
  beforeStart: '2026-01-01', beforeEnd: '2026-01-02', campaignStart: '2026-01-03', campaignEnd: '2026-01-04',
  afterStart: '2026-01-05', afterEnd: '2026-01-06', socialProductNames: ['Synthetic product'],
};
const social = (id: string, date: string, changes = {}) => ({
  social_post_id: id, date, brand: 'Huskie', source: 'social', monday_product: 'Other product',
  social_impressions: 100, social_interactions: 10, social_engagement: 7, ...changes,
});
const rows = [
  social('selected-before', '2026-01-01'), social('selected-during', '2026-01-03'),
  social('selected-during', '2026-01-04', { social_impressions: 300, social_interactions: 20 }),
  social('selected-after', '2026-01-06'),
  social('neighbor', '2026-01-03', { monday_product: 'Synthetic product', social_impressions: 9999 }),
  social('selected-during', '2026-01-03', { brand: 'Ronin' }),
  social('selected-during', '2026-01-03', { source: 'ads' }),
  social('selected-during', '2025-12-31'), social('selected-during', '2026-01-07'),
];
const ids = ['selected-before', 'selected-during', 'selected-after'];
const baseline = { social_post_count: 99, social_impressions: 999, social_interactions: 888,
  social_engagement: 777, social_engagement_rate: 0.99, ga4_sessions: 42 };
type SocialMetrics = typeof baseline;
type SocialRows = typeof rows;
type Point = SocialMetrics & { bucket: string };
type Period = { start: string; end: string; summary: SocialMetrics; sourceAvailability: { social: boolean } };
type TestApi = {
  fetchWrapupSocialRows: (config: object, start: string, end: string) => Promise<SocialRows | null>;
  withExactSocial: (summary: SocialMetrics, rows: SocialRows | null) => SocialMetrics;
  mergeExactSocialTimeSeries: (points: Point[], rows: SocialRows | null, grain: string) => Point[];
  loadSpartacoProductWrapup: (slug: string) => Promise<{
    periods: Period[];
    fullWindowTimeSeries: Point[];
  } | null>;
};
function harness(selectedConfig: object, warehouse = rows) {
  const queries: { column: string; values: unknown[] }[] = [];
  let clientCalls = 0;
  const createSpartacoSupabaseClient = () => {
    clientCalls++;
    let selected = [...warehouse];
    const query = {
      from(table: string) { assert.equal(table, 'spartaco_master_products'); return this; },
      select() { return this; },
      eq(column: string, value: unknown) { selected = selected.filter(row => row[column as keyof typeof row] === value); return this; },
      gte(column: string, value: string) { selected = selected.filter(row => String(row[column as keyof typeof row]) >= value); return this; },
      lte(column: string, value: string) { selected = selected.filter(row => String(row[column as keyof typeof row]) <= value); return this; },
      in(column: string, values: unknown[]) { queries.push({ column, values }); selected = selected.filter(row => values.includes(row[column as keyof typeof row])); return this; },
      limit() { return Promise.resolve({ data: selected, error: null }); },
    };
    return query;
  };
  const context = { module: { exports: {} as TestApi },
    unstable_cache: (fn: unknown) => fn, createSpartacoSupabaseClient,
    getPrivateSpartacoWrapups: () => [selectedConfig], validateGscPageSnapshot: () => {}, pageMetrics: () => ({}),
    fetchSpartacoProductData: async () => ({ summary: { ...baseline }, sourceAvailability: { social: true },
      timeSeries: [], timeSeriesGrain: 'day' }),
    fetchSpartacoMetaAds: async () => ({}), deriveSpartacoCampaignType: () => 'LEAD',
  };
  const isolated = source.replace(/^import .*;\n/gm, '') + `
// Unrelated sources are empty; social fetching, summaries, availability and timeline stay real.
buildEmailBenchmark = async () => ({});
buildEmailDetails = async () => [];
fetchLandingPageGa4Rows = async () => [];
fetchWrapupGscRows = async () => null;
fetchCampaignAdRows = async () => [];
buildPaidOverview = async () => ({});
export { fetchWrapupSocialRows, withExactSocial, mergeExactSocialTimeSeries };
`;
  runInNewContext(transformSync(isolated, { loader: 'ts', format: 'cjs' }).code, context);
  return { api: context.module.exports, queries, clientCalls: () => clientCalls };
}

test('exact IDs take precedence without product OR, scoped to brand, source and inclusive dates', async () => {
  const { api, queries } = harness(config);
  const scoped = { ...config, socialPostIds: ids };
  const result = await api.fetchWrapupSocialRows(scoped, config.campaignStart, config.campaignEnd);
  assert.deepEqual(plain(result), rows.slice(1, 3));
  assert.deepEqual(queries, [{ column: 'social_post_id', values: ids }]);
  assert.deepEqual(plain(await api.fetchWrapupSocialRows({ ...scoped, socialProductNames: undefined }, config.campaignStart, config.campaignEnd)), rows.slice(1, 3));
});

test('explicit empty IDs means no verified posts, with no query or fallback', async () => {
  const { api, clientCalls } = harness(config);
  assert.deepEqual(plain(await api.fetchWrapupSocialRows({ ...config, socialPostIds: [] }, config.beforeStart, config.afterEnd)), []);
  assert.equal(clientCalls(), 0);
});

test('legacy product-only and default selection are unchanged', async () => {
  const { api, queries } = harness(config);
  assert.deepEqual(plain(await api.fetchWrapupSocialRows(config, config.campaignStart, config.campaignEnd)), [rows[4]]);
  assert.deepEqual(queries, [{ column: 'monday_product', values: config.socialProductNames }]);
  for (const socialProductNames of [undefined, []]) {
    assert.equal(await api.fetchWrapupSocialRows({ ...config, socialProductNames }, config.beforeStart, config.afterEnd), null);
  }
  assert.equal(api.withExactSocial(baseline, null), baseline);
});

test('summary recomputes the interaction/impression rate and clears stale rates for zero impressions', () => {
  const { api } = harness(config);
  const summary = api.withExactSocial(baseline, rows.slice(1, 3));
  assert.deepEqual(plain(summary), { ...baseline, social_post_count: 1, social_impressions: 400,
    social_interactions: 30, social_engagement: 14, social_engagement_rate: 0.075 });
  for (const selected of [[], [social('zero', '2026-01-03', { social_impressions: 0 })]]) {
    assert.equal(api.withExactSocial(baseline, selected).social_engagement_rate, 0);
  }
});

for (const socialPostIds of [ids, [], ['missing-post']]) {
  test(`loader uses the same selected IDs for all periods, availability and full timeline (${socialPostIds.length})`, async () => {
    const { api, queries } = harness({ ...config, socialPostIds });
    const report = await api.loadSpartacoProductWrapup(config.slug);
    assert.ok(report);
    const expected = socialPostIds === ids ? [[1, 100, 10, 7], [1, 400, 30, 14], [1, 100, 10, 7]] : [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let i = 0; i < report.periods.length; i++) {
      const period: Period = report.periods[i];
      const keys = ['social_post_count', 'social_impressions', 'social_interactions', 'social_engagement'] as const;
      assert.deepEqual(keys.map(key => period.summary[key]), expected[i]);
      assert.equal(period.sourceAvailability.social, expected[i][0] > 0);
      assert.equal(period.summary.social_engagement_rate, expected[i][1] ? expected[i][2] / expected[i][1] : 0);
      const points: Point[] = report.fullWindowTimeSeries.filter(point => point.bucket >= period.start && point.bucket <= period.end);
      for (const key of keys.slice(1)) {
        assert.equal(points.reduce((sum, point) => sum + point[key], 0), period.summary[key]);
      }
      for (const point of points) assert.equal(point.social_engagement_rate, point.social_impressions ? point.social_interactions / point.social_impressions : 0);
    }
    assert.equal(report.fullWindowTimeSeries.length, 6);
    assert.ok(queries.every(query => query.column === 'social_post_id'));
    assert.equal(queries.length, socialPostIds.length ? 4 : 0);
  });
}

for (const grain of ['day', 'week', 'month']) {
  test(`selected social replaces broad timeline metrics at ${grain} grain`, async () => {
    const { api } = harness(config);
    const selected = await api.fetchWrapupSocialRows({ ...config, socialPostIds: ids }, config.beforeStart, config.afterEnd);
    const buckets = grain === 'day' ? ['2026-01-01', '2026-01-03', '2026-01-04', '2026-01-06', '2026-01-07']
      : grain === 'week' ? ['2025-12-29', '2026-01-05', '2026-01-12'] : ['2026-01', '2026-02'];
    const points = buckets.map(bucket => ({ bucket, ...baseline }));
    const result = api.mergeExactSocialTimeSeries(points, selected, grain);
    for (const key of ['social_impressions', 'social_interactions', 'social_engagement'] as const) {
      assert.equal(result.reduce((sum, point) => sum + point[key], 0), api.withExactSocial(baseline, selected)[key]);
    }
    assert.equal(result.at(-1)!.social_post_count, 0);
    assert.equal(result.at(-1)!.social_engagement_rate, 0);
    assert.ok(result.every(point => point.ga4_sessions === 42));
    assert.equal(api.mergeExactSocialTimeSeries(points, null, grain), points);
    assert.ok(api.mergeExactSocialTimeSeries(points, [], grain).every(point => point.social_impressions === 0 && point.social_engagement_rate === 0));
  });
}
