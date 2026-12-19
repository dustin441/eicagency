import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBrandDashboard, type Repository } from './barbri-brand-report.ts';
import type { ProviderRow } from './barbri-brand-core.ts';
const row: ProviderRow = { date: '2026-03-04', campaign_id: '1', campaign_name: 'Search', account_id: 'a', currency: 'USD', timezone: 'America/New_York', spend: 100, impressions: 1000, clicks: 50, purchases: 4, purchase_value: 400, leads: 2, checkouts: null, conversion_value: 600, conversions: 6, product: 'Advanced Paralegal', updated_at: '2026-03-05T10:00:00Z' };
const now = new Date('2026-03-06T12:00:00Z');
const repository = (overrides: Partial<Repository> = {}): Repository => ({ metadata: async platform => platform === 'google' ? row : null, rows: async () => [row], budget: async () => null, ...overrides });
test('daily chart exposes existing North Star summaries with the same CLS tracked-lead scope', async () => {
  const lead = { ...row, campaign_name: 'paralegal-leads', leads: 10, spend: 100 };
  const purchase = { ...row, campaign_id: 'purchase', campaign_name: 'course-purchase', leads: null, spend: 300 };
  const report = await buildBrandDashboard('cls', {}, repository({ metadata: async () => row, rows: async () => [lead, purchase] }), now);
  const meta = report.providers.find(p => p.platform === 'meta')!;
  assert.deepEqual(meta.daily[0].metrics, meta.current);
  assert.equal(meta.daily[0].metrics.cpl, 10);
  assert.equal(meta.daily[0].spend, 400);
});
test('provider failure is atomic, independent from other channels and never represented by zero', async () => {
  const report = await buildBrandDashboard('cls', {}, repository({ metadata: async () => row, rows: async (platform, start) => { if (platform === 'meta' && start === '2026-02-01') throw new Error('secret'); return [row]; } }), now);
  assert.equal(report.providers[0].status, 'available');
  assert.equal(report.providers[1].status, 'error');
  assert.equal(report.providers[1].current, null);
  assert.equal(JSON.stringify(report).includes('secret'), false);
  assert.equal(report.pacing.spend, 200);
  assert.deepEqual(report.pacing.excludedPlatforms, ['Meta Ads']);
  assert.equal(report.providers[0].products?.find(p => p.name === 'Advanced Paralegal')?.current.leads, 2);
  assert.equal(report.providers[0].products?.find(p => p.name === 'Paralegal')?.current.leads, null);
});
test('unverified channels stay unavailable and calendar pacing ignores historical selection', async () => {
  const calls: string[] = [];
  const report = await buildBrandDashboard('barreview', { start: '2025-12-01', end: '2025-12-31', channel: 'google' }, repository({ rows: async (_platform, start, end) => { calls.push(`${start}/${end}`); return [row]; } }), now);
  assert.ok(calls.includes('2026-03-01/2026-03-05'));
  assert.equal(report.filters.start, '2025-12-01');
  assert.equal(report.providers.length, 1);
  assert.equal(report.pacing.budget, null);
  const all = await buildBrandDashboard('adaptibar', {}, repository(), now);
  assert.equal(all.providers[1].status, 'unavailable');
  assert.equal(all.providers[2].current, null);
});
test('CLS Meta uses tracked lead aggregation in totals, comparisons, products and campaigns', async () => {
  const lead = { ...row, campaign_name: 'cls-us-all-meta-paralegal-fullfunnel-leads', leads: 583, spend: 1166 };
  const purchase = { ...row, campaign_id: 'purchase', campaign_name: 'cls-us-all-meta-courses-mofu-blackfriday-purchases', leads: null, spend: 900 };
  const report = await buildBrandDashboard('cls', {}, repository({ metadata: async () => row, rows: async () => [lead, purchase] }), now);
  const meta = report.providers.find(p => p.platform === 'meta')!;
  for (const metrics of [meta.current, meta.previous, meta.products.find(p => p.name === 'Advanced Paralegal')!.current]) {
    assert.equal(metrics!.leads, 583);
    assert.equal(metrics!.cpl, 2);
    assert.equal(metrics!.purchases, 8);
  }
  assert.equal(meta.campaigns.find(c => c.name === purchase.campaign_name)!.current.leads, null);
});
test('pacing uses one completed-day cutoff across sources without changing selected periods', async () => {
  const calls: string[] = [];
  const report = await buildBrandDashboard('cls', { start: '2025-12-01', end: '2025-12-31', comp_start: '2025-11-01', comp_end: '2025-11-30' }, repository({ metadata: async () => row, rows: async (platform, start, end) => { calls.push(`${platform}/${start}/${end}`); return [{ ...row, spend: start === '2026-02-27' ? 700 : end === '2026-03-05' ? 500 : 999 }]; } }), now);
  for (const p of report.providers) {
    assert.ok(calls.includes(`${p.platform}/2026-03-01/2026-03-05`));
    assert.equal(p.pacingWindow!.elapsed, 5);
    assert.equal(p.current!.spend, 999);
    assert.equal(p.previous!.spend, 999);
  }
  assert.equal(report.pacing.spend, 1500);
  assert.equal(report.pacing.dailySpend7, 300);
  assert.equal(report.pacing.projected, 9300);
});
test('first account-local day has zero month spend and independently validated rolling projection', async () => {
  const calls: string[] = [];
  const report = await buildBrandDashboard('criticalpass', {}, repository({ rows: async (_platform, start, end) => { calls.push(`${start}/${end}`); return [{ ...row, spend: 70 }]; } }), new Date('2026-03-01T12:00:00Z'));
  assert.deepEqual(calls, ['2026-02-22/2026-02-28']);
  assert.equal(report.providers[0].current!.spend, null);
  assert.equal(report.providers[0].pacingWindow!.elapsed, 0);
  assert.equal(report.providers[0].pacing!.spend, 0);
  assert.equal(report.pacing.spend, 0);
  assert.equal(report.pacing.dailySpend7, 10);
  assert.equal(report.pacing.projected, 310);
  assert.equal(report.pacing.requiredDaily, null);
});
test('partial-source pacing uses independent seven complete days and exposes missing sources', async () => {
  const calls: string[] = [];
  const report = await buildBrandDashboard('barreview', { start: '2025-01-01', end: '2025-01-31' }, repository({
    budget: async (_id, month) => { assert.equal(month, '2026-03-01'); return 3100; },
    rows: async (platform, start, end) => { calls.push(`${platform}/${start}/${end}`); return [{ ...row, spend: start === '2026-02-27' ? 140 : 500 }]; },
  }), now);
  assert.ok(calls.includes('google/2026-02-27/2026-03-05'));
  assert.equal(report.pacing.spend, 500);
  assert.equal(report.pacing.dailySpend7, 20);
  assert.equal(report.pacing.requiredDaily, 100);
  assert.equal(report.pacing.projected, 1020);
  assert.deepEqual(report.pacing.includedPlatforms, ['Google Ads']);
  assert.deepEqual(report.pacing.excludedPlatforms, ['Meta Ads', 'Reddit', 'LinkedIn Ads']);
  assert.deepEqual(report.pacing.window, { start: '2026-03-01', end: '2026-03-05', days: 31, elapsed: 5 });
  assert.deepEqual(report.pacing.last7Window, { start: '2026-02-27', end: '2026-03-05' });
  const pe = await buildBrandDashboard('pe', {}, repository(), now);
  assert.ok(pe.pacing.excludedPlatforms.includes('Strafford Webinars'));
});
test('missing rolling delivery does not erase verified first-day zero month spend', async () => {
  const report = await buildBrandDashboard('criticalpass', {}, repository({ rows: async () => [], budget: async () => 3100 }), new Date('2026-03-01T12:00:00Z'));
  assert.equal(report.pacing.spend, 0);
  assert.equal(report.pacing.requiredDaily, 100);
  assert.equal(report.pacing.dailySpend7, null);
  assert.equal(report.pacing.projected, null);
  assert.deepEqual(report.pacing.includedPlatforms, ['Google Ads']);
});
test('mixed currency or account timezone rejects misleading aggregate', async () => {
  const report = await buildBrandDashboard('pe', {}, repository({ rows: async () => [row, { ...row, currency: 'GBP' }] }), now);
  assert.equal(report.providers[0].status, 'error');
  assert.equal(report.providers[0].current, null);
});
test('Bar Review separates outside lead campaigns from every main surface without mutating rows', async () => {
  const outsideMeta = { ...row, campaign_id: 'ft', campaign_name: 'BR_FT_Leads_US', spend: 900, leads: 30 };
  const outsideLinkedin = { ...row, campaign_id: 'sme', campaign_name: 'SME firms', spend: 800, leads: 20 };
  const enterprise = { ...row, campaign_id: 'gov', campaign_name: 'Government and Enterprise', spend: 700, leads: 10 };
  const originals = [outsideMeta, outsideLinkedin, enterprise].map(r => ({ ...r }));
  const report = await buildBrandDashboard('barreview', {}, repository({
    metadata: async () => row,
    rows: async (platform, start) => [row, ...(platform === 'meta' ? [outsideMeta] : platform === 'linkedin' ? [outsideLinkedin, enterprise] : [])].map(r => start === '2026-02-01' ? { ...r, spend: r.spend! / 2, leads: r.leads! / 2 } : r),
  }), now);
  for (const provider of report.providers.filter(p => p.status === 'available')) {
    assert.equal(provider.current!.spend, 100);
    assert.equal(provider.previous!.spend, 50);
    assert.equal(provider.pacing!.spend, 100);
    assert.deepEqual(provider.campaigns.map(c => c.name), ['Search']);
    assert.deepEqual(provider.daily, [{ date: row.date, spend: 100, metrics: provider.current }]);
  }
  assert.equal(report.pacing.spend, 300);
  assert.equal(report.pacing.dailySpend7, 300 / 7);
  assert.deepEqual(report.outside.map(p => p.platform), ['meta', 'linkedin']);
  assert.equal(report.outside[0].current!.spend, 900);
  assert.equal(report.outside[0].previous!.spend, 450);
  assert.equal(report.outside[0].current!.leads, 30);
  assert.equal(report.outside[1].current!.spend, 1500);
  assert.equal(report.outside[1].previous!.leads, 15);
  assert.deepEqual([outsideMeta, outsideLinkedin, enterprise], originals);
});
test('campaign display names stay clean, identity separate and spend sorts descending with stable nulls last', async () => {
  const rows = [
    { ...row, campaign_id: 'z', campaign_name: 'Same', spend: null },
    { ...row, campaign_id: 'b', campaign_name: 'Same', spend: 200 },
    { ...row, campaign_id: 'a', campaign_name: 'Same', spend: 200 },
    { ...row, campaign_id: 'c', campaign_name: 'Same', spend: 0 },
  ];
  const report = await buildBrandDashboard('criticalpass', {}, repository({ rows: async () => rows }), now);
  assert.deepEqual(report.providers[0].campaigns.map(c => c.name), ['Same', 'Same', 'Same', 'Same']);
  assert.deepEqual(report.providers[0].campaigns.map(c => c.id), ['a / a', 'a / b', 'a / c', 'a / z']);
});
