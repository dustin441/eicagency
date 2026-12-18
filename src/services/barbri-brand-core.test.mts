import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, metricsForBrand, classifyProduct, resolveFilters, calendarWindow, fetchAllPages } from './barbri-brand-core.ts';

test('account-local MTD defaults and prior month comparison do not use the server date', () => {
  const now = new Date('2026-03-01T02:00:00Z');
  assert.deepEqual(calendarWindow(now, 'America/New_York'), { start: '2026-02-01', end: '2026-02-28', days: 28, elapsed: 28 });
  const filters = resolveFilters({}, 'America/New_York', now);
  assert.equal(filters.start, '2026-02-01');
  assert.equal(filters.comp_start, '2026-01-01');
  assert.equal(filters.end, '2026-02-27');
  assert.equal(filters.comp_end, '2026-01-27');
  assert.deepEqual(resolveFilters({}, 'UTC', new Date('2026-12-18T12:00:00Z')), { start: '2026-12-01', end: '2026-12-17', comp_start: '2026-11-01', comp_end: '2026-11-17', channel: 'all' });
  assert.equal(resolveFilters({}, 'UTC', new Date('2026-03-31T12:00:00Z')).comp_end, '2026-02-28');
  const first = resolveFilters({}, 'UTC', new Date('2026-03-01T12:00:00Z'));
  assert.equal(first.start, '2026-03-01');
  assert.equal(first.end, '2026-02-28');
  assert.equal(first.comp_start, '2026-02-01');
  assert.equal(first.comp_end, '2026-01-31');
  assert.equal(resolveFilters({ start: '2026-01-01', end: '2026-12-31', comp_start: '2024-01-01', comp_end: '2024-12-31' }, 'UTC', now).end, '2026-12-31');
  assert.throws(() => resolveFilters({ start: '2026-02-30' }, 'UTC', now), /Invalid/);
  assert.throws(() => resolveFilters({ channel: 'fake' }, 'UTC', now), /Invalid/);
  assert.throws(() => resolveFilters({ start: '2026-03-05', end: '2026-03-01' }, 'UTC', now), /Invalid/);
});
test('CLS classifies explicit products without leaking advanced leads into paralegal', () => {
  assert.equal(classifyProduct('Advanced Paralegal'), 'Advanced Paralegal');
  assert.equal(classifyProduct('Legal Nurse'), 'Legal Nurse');
  assert.equal(classifyProduct('Paralegal'), 'Paralegal');
  assert.equal(classifyProduct('unknown offering'), 'Other');
});
test('pagination fetches every page and rejects partial results on later errors', async () => {
  const calls: number[] = [];
  const result = await fetchAllPages(async (from, to) => { calls.push(from); assert.equal(to - from, 1); return { data: from === 0 ? [1, 2] : [3], error: null }; }, 2);
  assert.deepEqual(result, [1, 2, 3]);
  assert.deepEqual(calls, [0, 2]);
  await assert.rejects(fetchAllPages(async from => from === 0 ? { data: [1, 2], error: null } : { data: null, error: { message: 'private database details' } }, 2), /^Error: Unable to load complete provider data$/);
});

const row = { date: '2026-03-04', campaign_id: '1', campaign_name: 'Campaign', account_id: 'a', currency: 'USD', timezone: 'America/New_York', spend: 100, impressions: 2000, clicks: 40, purchases: 4, purchase_value: 400, leads: null, checkouts: null, conversion_value: 650, conversions: 6, product: 'Other', updated_at: '2026-03-05T10:00:00Z' };
test('CLS Meta tracked leads exclude non-lead spend without erasing purchases', () => {
  const result = aggregate([
    { ...row, campaign_name: 'cls-us-all-meta-paralegal-fullfunnel-leads', leads: 583, spend: 1166, purchases: 2 },
    { ...row, campaign_id: 'purchase', campaign_name: 'cls-us-all-meta-courses-mofu-blackfriday-purchases', leads: null, spend: 900, purchases: 3 },
  ], { trackedLeads: true });
  assert.equal(result.leads, 583);
  assert.equal(result.cpl, 2);
  assert.equal(result.spend, 2066);
  assert.equal(result.purchases, 5);
});
test('tracked leads remain unknown when a lead-named or previously mapped campaign has missing leads', () => {
  const lead = { ...row, campaign_name: 'cls-us-all-meta-paralegal-fullfunnel-leads', leads: 10 };
  for (const unknown of [{ ...lead, campaign_id: 'unmapped', leads: null }, { ...lead, campaign_name: 'Renamed', leads: null }]) {
    const result = aggregate([lead, unknown], { trackedLeads: true });
    assert.equal(result.leads, null);
    assert.equal(result.cpl, null);
  }
  assert.equal(aggregate([row], { trackedLeads: true }).leads, null);
  assert.equal(aggregate([{ ...lead, leads: 0 }], { trackedLeads: true }).leads, 0);
  assert.equal(aggregate([{ ...lead, leads: 0 }], { trackedLeads: true }).cpl, null);
});
test('purchase revenue and generic conversion value remain independent; null is not zero', () => {
  const result = aggregate([row]);
  assert.equal(result.roas, 4);
  assert.equal(result.conversion_value, 650);
  assert.equal(result.cpp, 25);
  assert.equal(result.leads, null);
  assert.equal(aggregate([{ ...row, purchases: null }]).purchases, null);
  assert.equal(aggregate([{ ...row, purchases: 0 }]).purchases, 0);
  assert.equal(aggregate([{ ...row, purchases: 0 }]).cpp, null);
  assert.equal(aggregate([row, { ...row, purchase_value: null }]).purchase_value, null);
  assert.equal(aggregate([]).spend, null);
  assert.deepEqual(metricsForBrand('barreview', 'google'), ['spend', 'purchase_value', 'roas']);
  assert.deepEqual(metricsForBrand('adaptibar', 'meta'), ['spend', 'checkouts', 'cost_checkout']);
  assert.deepEqual(metricsForBrand('adaptibar', 'reddit'), ['spend', 'conversion_value']);
  assert.deepEqual(metricsForBrand('cls', 'meta'), ['spend', 'leads', 'cpl', 'purchases']);
  assert.deepEqual(metricsForBrand('criticalpass', 'google'), ['spend', 'conversions', 'cpa', 'conversion_value']);
});
