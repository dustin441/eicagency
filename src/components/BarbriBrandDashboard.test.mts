import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformSync } from 'esbuild';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as core from '../services/barbri-brand-core.ts';
import type { BrandDashboard } from '../services/barbri-brand-report';
const require = createRequire(import.meta.url);
const filterCalls: Record<string, unknown>[] = [];
const FilterBar = (props: Record<string, unknown>) => { filterCalls.push(props); return React.createElement('div', {}, 'Filters Date Range Compare to Channel Comparing', props.extraFilters as React.ReactNode); };
function loadLocal(id: string): unknown {
 const path = id.startsWith('@/') ? `../${id.slice(2)}` : id;
 const url = new URL(`${path}.tsx`, import.meta.url);
 const mod = { exports: {} };
 const code = transformSync(readFileSync(url, 'utf8'), { loader: 'tsx', format: 'cjs', jsx: 'automatic' }).code;
 vm.runInNewContext(code, { module: mod, exports: mod.exports, Intl, Set, require: (dep: string) => dep === '@/lib/utils' ? { cn: (...values: string[]) => values.filter(Boolean).join(' ') } : require(dep) });
 return mod.exports;
}
const fixtureModule = { exports: {} as { default: React.ComponentType<{ data: BrandDashboard }>; sortRows: (rows: { name: string; current: core.Metrics; previous: core.Metrics }[], key: core.Metric | 'ctr', dir: 'asc' | 'desc') => { name: string }[]; nextSort: (sort: { key: string; dir: 'asc' | 'desc' }, key: string) => { key: string; dir: 'asc' | 'desc' } } };
// Model Next's server/client boundary; the real editor is independently unit/browser tested.
const source = transformSync(readFileSync(new URL('./BarbriBrandDashboard.tsx', import.meta.url), 'utf8'), { loader: 'tsx', format: 'cjs', jsx: 'automatic' }).code;
vm.runInNewContext(source, { module: fixtureModule, exports: fixtureModule.exports, Intl, Set, require: (id: string) => id === '@/services/barbri-brand-core' ? core : id === '@/components/FilterBar' ? { __esModule: true, default: FilterBar } : id === '@/components/KpiCards' ? loadLocal(id) : id === './BarbriBudgetEditor' ? { __esModule: true, default: () => React.createElement('button', { 'aria-label': 'Edit monthly budget' }) } : require(id) });
const BarbriBrandDashboard = fixtureModule.exports.default;
import { buildBrandDashboard } from '../services/barbri-brand-report';
import type { ProviderRow } from '../services/barbri-brand-core';
const row: ProviderRow = { date: '2026-12-17', campaign_id: 'campaign-123', campaign_name: 'Bar Review purchase', account_id: 'account-456', currency: 'USD', timezone: 'America/Chicago', spend: 700, impressions: 1000, clicks: 10, leads: 10, purchases: 2, purchase_value: 2000, checkouts: 3, conversions: 2, conversion_value: 2000, product: 'Other', updated_at: '2026-12-18T10:00:00Z' };

test('renders approved partial-source pacing, pencil, and matched completed-day comparison', async () => {
 const data = await buildBrandDashboard('barreview', {}, { metadata: async p => p === 'google' ? row : null, rows: async (_p, start, end) => row.date >= start && row.date <= end ? [row] : [], budget: async () => 10000 }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 for (const label of ['Spend through yesterday', 'Required / day', 'Spend / day (last 7 days)', 'Projected month spend', 'Reddit not included', 'Edit monthly budget']) assert.ok(html.includes(label), label);
 assert.deepEqual(filterCalls.at(-1)?.effectiveFilters, data.filters);
 assert.doesNotMatch(html, /Default: MTD through yesterday/);
 assert.match(html, /\$700\.00/);
 assert.doesNotMatch(html, /Full source coverage.*before blended pacing/);
 assert.doesNotMatch(html, /Default: MTD vs previous calendar month/);
});

test('renders outside Bar Review campaigns separately without appending account/campaign IDs', async () => {
 const outside = { ...row, campaign_id: 'outside-999', campaign_name: 'FT_Leads', spend: 350, leads: 12 };
 const data = await buildBrandDashboard('barreview', {}, { metadata: async p => p === 'meta' ? row : null, rows: async (_p, start, end) => row.date >= start && row.date <= end ? [row, outside] : [], budget: async () => null }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 assert.match(html, /Outside Bar Review pacing/);
 assert.match(html, /FT_Leads/);
 assert.match(html, /Leads/);
 assert.doesNotMatch(html, /account-456|campaign-123|outside-999/);
});

test('renders tracked-lead scope and the completed-day cutoff', async () => {
 const lead = { ...row, campaign_name: 'cls-us-all-meta-paralegal-fullfunnel-leads', product: 'Paralegal' };
 const data = await buildBrandDashboard('cls', {}, { metadata: async p => p === 'meta' ? lead : null, rows: async (_p, start, end) => row.date >= start && row.date <= end ? [lead] : [], budget: async () => null }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 assert.match(html, /Tracked lead campaigns/);
 assert.match(html, /CPL uses only.*lead.*spend/i);
 assert.match(html, /through 2026-12-17/);
 assert.match(html, /current day excluded/i);
 assert.equal((html.match(/>CLS product performance</g) ?? []).length, 1);
 assert.ok(html.indexOf('Campaign Performance') < html.indexOf('CLS product performance'));
});

test('uses shared KPI cards for delivery and approved provider-specific outcomes only', async () => {
 const data = await buildBrandDashboard('adaptibar', {}, { metadata: async p => p === 'google' ? row : null, rows: async (_p, start, end) => row.date >= start && row.date <= end ? [row] : [], budget: async () => null }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 for (const label of ['Impressions', 'Clicks', 'CTR', '1.00%', 'Conversion value', 'North Star']) assert.ok(html.includes(label), label);
 assert.doesNotMatch(html, /hover:shadow-xl|Calendar-month spend|Data available|rounded-3xl/);
 assert.doesNotMatch(html, />Purchases<|>ROAS<|>Checkouts<|Daily spend trend/);
 assert.doesNotMatch(html, /Performance Dashboard ·|Apply filters|method="get"/);
 assert.deepEqual(filterCalls.at(-1)?.effectiveFilters, data.filters);
 assert.equal((filterCalls.at(-1)?.channelOptions as unknown[]).length, 5);
});

test('consolidates campaigns across channels sorted by spend and renders comparable deltas', async () => {
 const previous = { ...row, date: '2026-11-17', spend: 350, purchase_value: 1000 };
 const data = await buildBrandDashboard('barreview', {}, { metadata: async p => ['google', 'meta'].includes(p) ? row : null, rows: async (p, start) => start.startsWith('2026-11') ? [previous] : [{ ...row, campaign_name: p === 'meta' ? 'Highest spend' : 'Lower spend', spend: p === 'meta' ? 900 : 700 }], budget: async () => 10000 }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 assert.equal((html.match(/>Campaign Performance</g) ?? []).length, 1);
 assert.match(html, />Channel</);
 assert.match(html, /aria-sort="descending"/);
 assert.ok(html.indexOf('Highest spend') < html.indexOf('Lower spend'));
 assert.match(html, /\+100\.0%/);
 assert.match(html, />CTR</);
 assert.match(html, /Cost \/ purchase/);
});

test('matches CBA pacing bar with completed-day ideal marker and existing rolling figures', async () => {
 const data = await buildBrandDashboard('barreview', {}, { metadata: async p => p === 'google' ? row : null, rows: async (_p, start, end) => row.date >= start && row.date <= end ? [row] : [], budget: async () => 10000 }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 for (const text of ['7.0% spent', '54.8% ideal pace', 'Behind Pace', 'role="progressbar"', 'Ideal pace', 'Required / day', 'Projected month spend']) assert.ok(html.includes(text), text);
});

test('renders a single Spend & Performance chart with scoped provider and metric controls', async () => {
 const data = await buildBrandDashboard('cls', {}, { metadata: async p => ['google', 'meta'].includes(p) ? row : null, rows: async () => [row], budget: async () => null }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 assert.equal((html.match(/>Spend &amp; Performance</g) ?? []).length, 1);
 assert.match(html, /aria-label="Chart channel"/);
 assert.match(html, /aria-pressed="true"[^>]*>Leads<\/button>/);
 assert.match(html, /aria-label="Chart metric"/);
 assert.doesNotMatch(html, /Daily spend trend|Creative|Ad Analysis/);
});

test('sort controls toggle directions and keep unknown values last without mutating rows', () => {
 const { sortRows, nextSort } = fixtureModule.exports;
 const summary = core.aggregate([row]);
 const rows = [
  { name: 'Unknown', current: { ...summary, spend: null }, previous: summary },
  { name: 'Low', current: { ...summary, spend: 100, clicks: 20 }, previous: summary },
  { name: 'High', current: { ...summary, spend: 900, clicks: 5 }, previous: summary },
 ];
 assert.equal(typeof sortRows, 'function');
 assert.equal(sortRows(rows, 'spend', 'desc').map(r => r.name).join(','), 'High,Low,Unknown');
 assert.equal(sortRows(rows, 'spend', 'asc').map(r => r.name).join(','), 'Low,High,Unknown');
 assert.equal(sortRows(rows, 'ctr', 'desc').map(r => r.name).join(','), 'Low,Unknown,High');
 assert.equal(rows[0].name, 'Unknown');
 assert.equal(nextSort({ key: 'spend', dir: 'desc' }, 'spend').dir, 'asc');
 assert.equal(nextSort({ key: 'spend', dir: 'asc' }, 'spend').dir, 'desc');
 assert.equal(nextSort({ key: 'spend', dir: 'asc' }, 'cpl').dir, 'desc');
});

for (const brand of core.BRANDS) test(`${brand.name} retains its approved Google outcome labels and one shared layout`, async () => {
 const data = await buildBrandDashboard(brand.key, {}, { metadata: async p => p === 'google' ? row : null, rows: async () => [row], budget: async () => null }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 assert.ok(html.includes(brand.name));
 for (const m of core.metricsForBrand(brand.key, 'google')) assert.ok(html.includes(core.METRIC_LABELS[m]), m);
 assert.equal((html.match(/>Spend &amp; Performance</g) ?? []).length, 1);
 assert.equal((html.match(/>Campaign Performance</g) ?? []).length, 1);
 assert.doesNotMatch(html, /Ad Analysis|Creative Deep Dive|Apply filters/);
});

test('renders unavailable sources and blank budgets without fake KPI values', async () => {
 const data = await buildBrandDashboard('adaptibar', {}, { metadata: async () => null, rows: async () => [], budget: async () => null }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 for (const label of ['AdaptiBar', 'Filters Date Range Compare to Channel Comparing', 'No budget configured', 'Meta Ads', 'Unavailable']) assert.ok(html.includes(label),label);
 assert.doesNotMatch(html, /\$0\.00/);
});
