import assert from 'node:assert/strict';
import { BRANDS } from '../../src/services/barbri-brand-core.ts';
import { fetchBarbriBrandDashboard } from '../../src/services/barbri-brand-analytics.ts';

const start = process.env.BARBRI_CHECK_START;
const end = process.env.BARBRI_CHECK_END;
const useDefault = process.env.BARBRI_CHECK_DEFAULT === '1';
assert(useDefault || (start && end), 'Set BARBRI_CHECK_DEFAULT=1 or explicit BARBRI_CHECK_START and BARBRI_CHECK_END for a read-only check');
for (const brand of BRANDS) {
  const dashboard = await fetchBarbriBrandDashboard(brand.key, useDefault ? {} : { start, end });
  const google = dashboard.providers.find(p => p.platform === 'google');
  assert.equal(google?.status, 'available', `${brand.key}: Google must load from the EIC data project`);
  assert(dashboard.providers.every(p => p.status !== 'error'), `${brand.key}: a connected source failed`);
  if (brand.key === 'cls') {
    const meta = dashboard.providers.find(p => p.platform === 'meta');
    assert(meta?.current?.leads !== null && meta?.current?.leads !== undefined, 'CLS configured leads must survive mixed objectives');
  }
  console.log(JSON.stringify({ brand: brand.key, filters: dashboard.filters, pacing: dashboard.pacing, outside: dashboard.outside, providers: dashboard.providers.map(p => ({ platform: p.platform, status: p.status, current: p.current, currency: p.currency, timezone: p.timezone, pacingWindow: p.pacingWindow })) }));
}
