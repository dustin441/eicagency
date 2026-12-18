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
const fixtureModule = { exports: {} as { default: React.ComponentType<{ data: BrandDashboard }> } };
// Model Next's server/client boundary; the real editor is independently unit/browser tested.
const source = transformSync(readFileSync(new URL('./BarbriBrandDashboard.tsx', import.meta.url), 'utf8'), { loader: 'tsx', format: 'cjs', jsx: 'automatic' }).code;
vm.runInNewContext(source, { module: fixtureModule, exports: fixtureModule.exports, Intl, Set, require: (id: string) => id === '@/services/barbri-brand-core' ? core : id === './BarbriBudgetEditor' ? { __esModule: true, default: () => React.createElement('button', { 'aria-label': 'Edit monthly budget' }) } : require(id) });
const BarbriBrandDashboard = fixtureModule.exports.default;
import { buildBrandDashboard } from '../services/barbri-brand-report';
import type { ProviderRow } from '../services/barbri-brand-core';
const row: ProviderRow = { date: '2026-12-17', campaign_id: 'campaign-123', campaign_name: 'Bar Review purchase', account_id: 'account-456', currency: 'USD', timezone: 'America/Chicago', spend: 700, impressions: 1000, clicks: 10, leads: 10, purchases: 2, purchase_value: 2000, checkouts: 3, conversions: 2, conversion_value: 2000, product: 'Other', updated_at: '2026-12-18T10:00:00Z' };

test('renders approved partial-source pacing, pencil, and matched completed-day comparison', async () => {
 const data = await buildBrandDashboard('barreview', {}, { metadata: async p => p === 'google' ? row : null, rows: async (_p, start, end) => row.date >= start && row.date <= end ? [row] : [], budget: async () => 10000 }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 for (const label of ['Spend through yesterday', 'Required / day', 'Spend / day (last 7 days)', 'Projected month spend', 'Reddit not included', 'Edit monthly budget']) assert.ok(html.includes(label), label);
 assert.match(html, /2026-12-01 – 2026-12-17 vs 2026-11-01 – 2026-11-17/);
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
});

test('renders unavailable sources and blank budgets without fake KPI values', async () => {
 const data = await buildBrandDashboard('adaptibar', {}, { metadata: async () => null, rows: async () => [], budget: async () => null }, new Date('2026-12-18T12:00:00Z'));
 const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
 for (const label of ['AdaptiBar', 'name="comp_start"', 'name="comp_end"', 'name="channel"', 'No budget configured', 'Meta Ads', 'Unavailable']) assert.ok(html.includes(label),label);
 assert.doesNotMatch(html, /\$0\.00/);
});
