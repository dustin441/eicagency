import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';
const imported = await tsImport('./BarbriBrandDashboard.tsx', import.meta.url);
const BarbriBrandDashboard = imported.default.default ?? imported.default;
import { buildBrandDashboard } from '../services/barbri-brand-report';
import type { ProviderRow } from '../services/barbri-brand-core';

test('renders tracked-lead scope and completed-day provider projections even with missing channels', async () => {
  const row: ProviderRow = { date: '2026-03-05', campaign_id: 'lead', campaign_name: 'cls-us-all-meta-paralegal-fullfunnel-leads', account_id: 'a', currency: 'USD', timezone: 'America/Chicago', spend: 500, impressions: 1000, clicks: 10, leads: 100, purchases: 2, purchase_value: 20, checkouts: null, conversions: 100, conversion_value: 20, product: 'Paralegal', updated_at: '2026-03-06T10:00:00Z' };
  const data = await buildBrandDashboard('cls', {}, { metadata: async p => p === 'meta' ? row : null, rows: async () => [row], budget: async () => null }, new Date('2026-03-06T12:00:00Z'));
  const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
  assert.match(html, /Tracked lead campaigns/);
  assert.match(html, /CPL uses only.*lead.*spend/i);
  assert.match(html, /through 2026-03-05/);
  assert.match(html, /Projected month spend:/);
  assert.match(html, /\$3,100\.00/);
  assert.match(html, /current day excluded/i);
});

test('renders unavailable sources, independent URL controls and explicit missing budgets without fake KPIs', async () => {
  const data = await buildBrandDashboard('adaptibar', {}, { metadata: async () => null, rows: async () => [], budget: async () => null }, new Date('2026-03-06T12:00:00Z'));
  const html = renderToStaticMarkup(React.createElement(BarbriBrandDashboard, { data }));
  assert.match(html, /AdaptiBar/);
  assert.match(html, /name="comp_start"/);
  assert.match(html, /name="comp_end"/);
  assert.match(html, /name="channel"/);
  assert.match(html, /No budget configured/);
  assert.match(html, /Meta Ads/);
  assert.match(html, /checkouts/i);
  assert.match(html, /Unavailable/);
  assert.doesNotMatch(html, /\$0\.00/);
  assert.doesNotMatch(html, /Strafford.*connected/i);
});
