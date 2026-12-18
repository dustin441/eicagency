import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBrandDashboard, type Repository } from './barbri-brand-report.ts';
import type { ProviderRow } from './barbri-brand-core.ts';
const row: ProviderRow = { date: '2026-03-04', campaign_id: '1', campaign_name: 'Search', account_id: 'a', currency: 'USD', timezone: 'America/New_York', spend: 100, impressions: 1000, clicks: 50, purchases: 4, purchase_value: 400, leads: 2, checkouts: null, conversion_value: 600, conversions: 6, product: 'Advanced Paralegal', updated_at: '2026-03-05T10:00:00Z' };
const now = new Date('2026-03-06T12:00:00Z');
const repository = (overrides: Partial<Repository> = {}): Repository => ({ metadata: async platform => platform === 'google' ? row : null, rows: async () => [row], budget: async () => null, ...overrides });
test('provider failure is atomic, independent from other channels and never represented by zero', async () => {
  const report = await buildBrandDashboard('cls', {}, repository({ metadata: async () => row, rows: async (platform, start) => { if (platform === 'meta' && start === '2026-02-01') throw new Error('secret'); return [row]; } }), now);
  assert.equal(report.providers[0].status, 'available');
  assert.equal(report.providers[1].status, 'error');
  assert.equal(report.providers[1].current, null);
  assert.equal(JSON.stringify(report).includes('secret'), false);
  assert.equal(report.pacing.spend, null);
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
  assert.equal(meta.campaigns.find(c => c.name.includes('(a / purchase)'))!.current.leads, null);
});
test('pacing uses one completed-day cutoff across sources without changing selected periods', async () => {
  const calls: string[] = [];
  const report = await buildBrandDashboard('cls', { start: '2025-12-01', end: '2025-12-31', comp_start: '2025-11-01', comp_end: '2025-11-30' }, repository({ metadata: async () => row, rows: async (platform, start, end) => { calls.push(`${platform}/${start}/${end}`); return [{ ...row, spend: end === '2026-03-05' ? 500 : 999 }]; } }), now);
  for (const p of report.providers) {
    assert.ok(calls.includes(`${p.platform}/2026-03-01/2026-03-05`));
    assert.equal(p.pacingWindow!.elapsed, 5);
    assert.equal(p.current!.spend, 999);
    assert.equal(p.previous!.spend, 999);
  }
  assert.equal(report.pacing.spend, 1500);
  assert.equal(report.pacing.projected, 9300);
});
test('first account-local day has no completed-day pacing query or projection', async () => {
  const calls: string[] = [];
  const report = await buildBrandDashboard('criticalpass', {}, repository({ rows: async (_platform, start, end) => { calls.push(`${start}/${end}`); return [row]; } }), new Date('2026-03-01T12:00:00Z'));
  assert.equal(calls.length, 2);
  assert.equal(report.providers[0].pacingWindow!.elapsed, 0);
  assert.equal(report.providers[0].pacing!.spend, null);
  assert.equal(report.pacing.spend, null);
  assert.equal(report.pacing.projected, null);
});
test('mixed currency or account timezone rejects misleading aggregate', async () => {
  const report = await buildBrandDashboard('pe', {}, repository({ rows: async () => [row, { ...row, currency: 'GBP' }] }), now);
  assert.equal(report.providers[0].status, 'error');
  assert.equal(report.providers[0].current, null);
});
