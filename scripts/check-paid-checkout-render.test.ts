import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
test('actual report sections render checkout labels, retain counts, and hide lead benchmarks', async () => {
  const names = ['PeriodCard', 'TopLineDigitalScorecard', 'PaidPerformanceScorecard', 'LeadCaptureBreakdownSection', 'OutcomeAttributionSnapshot', 'ComparisonBars'];
  const source = readFileSync('src/app/dashboard/spartaco/wrapups/[slug]/page.tsx', 'utf8');
  const built = await build({ stdin: { contents: source + `\nexport { ${names.join(',')} };`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false, jsx: 'automatic', plugins: [{ name: 'render-fixture', setup(b) {
    b.onResolve({ filter: /^@\/services\/spartaco-product-wrapups$|^@\/lib\/auth-guard$|^next\/navigation$|^@\/components\// }, args => ({ path: args.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const fetchSpartacoProductWrapup = () => {}; export const requireClientAccess = () => {}; export const notFound = () => {}; export default () => null;' }));
  } }] });
  const compiled = { exports: {} as Record<string, React.ComponentType<Record<string, unknown>>> };
  new Function('module', 'exports', 'require', built.outputFiles[0].text)(compiled, compiled.exports, require);
  const summary = Object.fromEntries([...source.matchAll(/summary\.([a-z_]+)/g)].map(match => [match[1], 0]));
  summary.ad_conversions = 4;
  const period = { summary, label: 'Synthetic period', key: 'during', start: '2026-01-01', end: '2026-01-28', salesSpend: 0 };
  const data = { impressions: 20, clicks: 8, ctr: .4, cpc: 5, hasLeadCampaign: true, leads: 4, cpl: 10, cost: 40, revenue: 0, purchases: 0, roas: 0, benchmarkCpl: 2, benchmarkProducts: 3, cplDelta: 4, cplRank: 3 };
  const props = { period, periods: [period], data, rows: [{ key: 'onsite_google_ads', label: 'On-site / Google Ads', description: 'Higher CPL', leads: 4, cost: 40, cpl: 10, impressions: 20, clicks: 8, campaigns: ['Synthetic'] }], attribution: { totalTrackedLeads: 4, paidTrackedLeads: 4, nonPaidTrackedLeads: null, totalOnlineSales: 0, paidAttributedSales: 0, totalSessions: 0, paidSessions: 0, haloSessions: 0, totalEngagedSessions: 0, paidEngagedSessions: 0, haloEngagedSessions: 0 } };
  for (const name of names) {
    const component = compiled.exports[name];
    const checkout = renderToStaticMarkup(React.createElement(component, { ...props, paidConversionType: 'checkout' }));
    assert.match(checkout, /Checkout actions/);
    assert.match(checkout, />4</);
    assert.doesNotMatch(checkout, /CPL|Tracked [Ll]eads|Lead-focused|Scheduled demos|Cross-product benchmark|CPL rank|higher intent|stronger intent/);
    const lead = renderToStaticMarkup(React.createElement(component, props));
    assert.doesNotMatch(lead, /Checkout actions|Cost per checkout action/);
    if (name === 'PaidPerformanceScorecard') {
      assert.match(checkout, /Cost per checkout action/);
      assert.match(lead, /Cross-product benchmark/);
    }
  }
});
