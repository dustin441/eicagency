import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { buildKangCreatives } from './kang-creatives.ts';
import type { KangRow } from './kang-metrics.ts';
import { formatTraffic, sortTrafficCreatives, weightedTrafficCtr } from '../lib/creative-traffic.ts';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// Load TS/TSX with the project's TypeScript compiler. Stub only the server boundary/client factory.
function load(file: string, stubs: Record<string, unknown> = {}): unknown {
  const source = readFileSync(file, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2017, esModuleInterop: true } }).outputText;
  const compiled = { exports: {} };
  const localRequire = (id: string): unknown => {
    if (id in stubs) return stubs[id];
    if (id.startsWith('.') || id.startsWith('@/')) {
      const base = id.startsWith('@/') ? path.join(root, id.slice(2)) : path.resolve(path.dirname(file), id);
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`]) {
        try { if (readFileSync(candidate).length) return load(candidate, stubs); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      }
    }
    return require(id);
  };
  new Function('require', 'module', 'exports', code)(localRequire, compiled, compiled.exports);
  return compiled.exports;
}
const row = (extra: Partial<KangRow> = {}): KangRow => ({ account_id: '1683292242584249', date: '2026-11-19', campaign_id: 'c', campaign_name: 'Campaign', adset_id: 's', adset_name: 'Set', ad_id: 'a', ad_name: 'Ad A', impressions: 100, clicks: 999, link_clicks: 10, cost: 1.25, landing_page_views: 5, updated_at: null, ...extra });

test('traffic formatting, weighted header and sorting preserve cents, true zero and missing metrics', () => {
  const ads = buildKangCreatives([row(), row({ ad_id: 'b', cost: 3.75, impressions: 900, link_clicks: 20 }), row({ ad_id: 'missing', cost: null }), row({ ad_id: 'zero', cost: 0 })], []);
  assert.equal(formatTraffic(.125, 'money'), '$0.13');
  assert.equal(formatTraffic(0, 'money'), '$0.00');
  assert.equal(formatTraffic(null, 'money'), 'N/A');
  assert.equal(weightedTrafficCtr(ads.slice(0, 2)), 3);
  assert.deepEqual(sortTrafficCreatives(ads, 'linkCpc').map(a => a.adId), ['zero', 'a', 'b', 'missing']);
});

test('server scopes both queries, only enriches selected fact IDs, metadata failure preserves summary', async () => {
  const params = { start: '2026-11-19', end: '2026-11-20' };
  async function fetch(failMetadata: boolean) {
    const calls: unknown[][] = [];
    const client = { from(table: string) {
      const chain = {
        select(value: string) { calls.push([table, 'select', value]); return chain; },
        eq(...args: unknown[]) { calls.push([table, 'eq', ...args]); return chain; },
        gte(...args: unknown[]) { calls.push([table, 'gte', ...args]); return chain; },
        lte(...args: unknown[]) { calls.push([table, 'lte', ...args]); return chain; },
        order() { return chain; },
        range() { return Promise.resolve({ data: [row()], error: null }); },
        in(...args: unknown[]) { calls.push([table, 'in', ...args]); return Promise.resolve(failMetadata ? { data: null, error: { message: 'missing table' } } : { data: [{ account_id: row().account_id, ad_id: 'a', headline: 'Current headline' }], error: null }); },
      };
      return chain;
    } };
    const service = load(path.join(root, 'services/kang-analytics.ts'), { 'server-only': {}, '@/lib/spartaco-supabase-server': { createEicSupabaseClient: () => client } }) as typeof import('./kang-analytics');
    return { result: await service.fetchKangData(params), calls };
  }
  const success = await fetch(false);
  const failure = await fetch(true);
  assert.equal(failure.result.status, 'ready');
  assert.equal(failure.result.creativeMetadataStatus, 'unavailable');
  assert.deepEqual(failure.result.summary, success.result.summary);
  assert.deepEqual(failure.result.creatives[0].traffic, success.result.creatives[0].traffic);
  assert.equal(failure.result.creatives[0].headline, '');
  assert.equal(success.result.creatives[0].headline, 'Current headline');
  assert.ok(success.calls.some(c => JSON.stringify(c) === JSON.stringify(['kang_meta_daily', 'gte', 'date', params.start])));
  assert.ok(success.calls.some(c => JSON.stringify(c) === JSON.stringify(['kang_meta_daily', 'lte', 'date', params.end])));
  for (const table of ['kang_meta_daily', 'kang_meta_creatives']) assert.ok(success.calls.some(c => JSON.stringify(c) === JSON.stringify([table, 'eq', 'account_id', row().account_id])));
  assert.ok(success.calls.some(c => c[0] === 'kang_meta_daily' && c[1] === 'select' && String(c[2]).split(',').includes('actions')));
  assert.ok(success.calls.some(c => JSON.stringify(c) === JSON.stringify(['kang_meta_creatives', 'in', 'ad_id', ['a']])));
});

test('conversion facts join by ad ID, never names, and preserve missing and zero values', () => {
  const creatives = buildKangCreatives([row({ conversions: 2 }), row({ ad_id: 'b', conversions: '0', cost: 10 }), row({ ad_id: 'missing' })], [
    { account_id: row().account_id, ad_id: 'b', headline: 'Second ad' },
    { account_id: row().account_id, ad_id: 'a', headline: 'First ad' },
    { account_id: 'other', ad_id: 'a', headline: 'Wrong account' },
  ]);
  const byId = new Map(creatives.map(ad => [ad.adId, ad]));
  assert.equal(byId.get('a')?.headline, 'First ad');
  assert.equal(byId.get('a')?.traffic?.conversions, 2);
  assert.equal(byId.get('a')?.traffic?.costPerConversion, .625);
  assert.equal(byId.get('b')?.traffic?.conversions, 0);
  assert.equal(byId.get('b')?.traffic?.costPerConversion, null);
  assert.equal(byId.get('missing')?.traffic?.conversions, null);
});

test('opt-in conversion metrics retain real creative content and leave traffic default unchanged', () => {
  const { MetaAdPreviews } = load(path.join(root, 'components/AdPreviews.tsx')) as typeof import('../components/AdPreviews');
  const creatives = buildKangCreatives([row({ conversions: 2 })], [{ account_id: row().account_id, ad_id: 'a', image_url: 'https://example.com/conversion.jpg', primary_text: 'Synthetic creative copy', headline: 'Synthetic headline' }]);
  const conversion = renderToStaticMarkup(createElement(MetaAdPreviews, { creatives, metricMode: 'traffic', showConversionMetrics: true }));
  for (const text of ['Meta-reported conversions', 'Cost per conversion', 'Conversion rate', 'conversion.jpg', 'Synthetic creative copy', 'Synthetic headline', '$0.63']) assert.ok(conversion.includes(text), text);
  for (const text of ['ROAS', 'Leads', 'CPL', 'Sales']) assert.ok(!conversion.includes(text), text);
  const traffic = renderToStaticMarkup(createElement(MetaAdPreviews, { creatives, metricMode: 'traffic' }));
  assert.ok(!traffic.includes('Cost per conversion'));
  const missing = renderToStaticMarkup(createElement(MetaAdPreviews, { creatives: buildKangCreatives([row()], []), metricMode: 'traffic', showConversionMetrics: true }));
  assert.ok(missing.includes('N/A'));
});

test('Kang is conversion-first, has secondary expandable traffic and a conversion/spend chart', () => {
  // Stub chart sizing and URL-dependent filters only, preserving real dashboard markup.
  const Dashboard = (load(path.join(root, 'components/KangDashboardClient.tsx'), { '@/components/FilterBar': { __esModule: true, default: () => null } }) as typeof import('../components/KangDashboardClient')).default;
  const facts = [row({ conversions: 2, conversion_action_type: 'synthetic_event' })];
  const { aggregateKangRows } = load(path.join(root, 'services/kang-metrics.ts')) as typeof import('./kang-metrics');
  const html = renderToStaticMarkup(createElement(Dashboard, { data: { ...aggregateKangRows(facts), params: { start: row().date, end: row().date }, status: 'ready', creatives: buildKangCreatives(facts, []), creativeMetadataStatus: 'ready' } }));
  for (const text of ['Meta conversion report', 'Meta-reported conversions', 'Cost per conversion', 'Conversion rate', 'Daily conversions &amp; spend', '<details', 'Traffic diagnostics', 'synthetic_event']) assert.ok(html.includes(text), text);
  const headline = html.slice(html.indexOf('aria-label="Meta conversion headline metrics"'), html.indexOf('Daily conversions'));
  assert.ok(!headline.includes('Cost per LPV'));
  const scorecards = html.match(/<section aria-label="Meta conversion headline metrics"[^>]*>([\s\S]*?)<\/section>/)![1];
  const labels = [...scorecards.matchAll(/<p class="text-\[10px\][^"]*">([^<]+)<\/p>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['Impressions', 'Clicks', 'CTR', 'Spend', 'Conversions', 'Cost per conversion']);
  assert.ok(!scorecards.includes('Conversion rate'));
  assert.ok(scorecards.includes('Link clicks, not all clicks'));
  assert.ok(scorecards.includes('Link clicks / impressions'));
  assert.match(html, /aria-label="Meta conversion headline metrics" class="[^"]*2xl:grid-cols-6/);
  const source = readFileSync(path.join(root, 'components/KangDashboardClient.tsx'), 'utf8');
  assert.match(source, /dataKey="conversions"/);
  assert.doesNotMatch(source, /dataKey="landing_page_views"/);
});

test('shared card renders real metadata and traffic only, legacy lead and sales modes stay intact', () => {
  const { MetaAdPreviews } = load(path.join(root, 'components/AdPreviews.tsx')) as typeof import('../components/AdPreviews');
  const creatives = buildKangCreatives([row()], [{ account_id: row().account_id, ad_id: 'a', image_url: 'https://example.com/creative.jpg', primary_text: 'Real copy', headline: 'Real headline', destination_url: 'https://example.com/landing', cta_type: 'SHOP_NOW' }]);
  const traffic = renderToStaticMarkup(createElement(MetaAdPreviews, { creatives, metricMode: 'traffic', showAdIdentity: true }));
  for (const text of ['creative.jpg', 'Real copy', 'Real headline', 'Shop Now', 'example.com/landing', 'Link clicks', 'Link CTR', 'CPC (link)', 'Landing page views', 'Cost per LPV', '$1.25', 'Preview', 'Table', 'Ad ID:']) assert.ok(traffic.includes(text), text);
  for (const text of ['ROAS', 'Leads', 'CPL', 'Sales']) assert.ok(!traffic.includes(text), text);
  const missing = renderToStaticMarkup(createElement(MetaAdPreviews, { creatives: buildKangCreatives([row()], []), metricMode: 'traffic' }));
  assert.ok(missing.includes('Creative image unavailable'));
  assert.ok(missing.includes('CTA unavailable'));
  const lead = renderToStaticMarkup(createElement(MetaAdPreviews, { creatives: [{ ...creatives[0], leads: 5 }] }));
  assert.ok(lead.includes('Leads')); assert.ok(lead.includes('CPL')); assert.ok(!lead.includes('Landing page views'));
  const sales = renderToStaticMarkup(createElement(MetaAdPreviews, { creatives: [{ ...creatives[0], sales: 2, revenue: 100 }], metricMode: 'sales', salesCac: true }));
  assert.ok(sales.includes('Sales')); assert.ok(sales.includes('CAC')); assert.ok(sales.includes('ROAS'));
});
