import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { isNsiMetaLeadRow, splitNsiConversions } from './nsi-conversion-metrics.ts';

const service = readFileSync('src/services/nsi-analytics.ts', 'utf8');
const helpers = service.slice(service.indexOf('function emptyConversionTableFields('), service.indexOf('function buildChannelRows('));
const aggregate = service.slice(service.indexOf('function buildSubCampaignRows('), service.indexOf('function buildCampaignRows('));
const js = ts.transpileModule(`${helpers}\n${aggregate}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2020 },
}).outputText;
const buildRows = new Function('splitNsiConversions', 'isNsiMetaLeadRow', 'PLACEHOLDER', `${js}; return buildSubCampaignRows;`)(
  splitNsiConversions, isNsiMetaLeadRow, '-',
) as (current: Record<string, unknown>[], previous: Record<string, unknown>[]) => Record<string, number | string>[];
const row = (sub_campaign: string, cost: number, overrides: Record<string, unknown> = {}) => ({
  sub_campaign, cost, ad_channel: 'Google', clicks: 0, impressions: 0,
  conversions: 0, hubspot_conversions: 0, sessions: 0, engaged_sessions: 0, ...overrides,
});

test('hides zero-spend subcampaigns even with sessions, conversions, or prior-period spend', () => {
  const current = [
    row('sessions-only', 0, { sessions: 280, engaged_sessions: 59 }),
    row('conversions-only', 0, { conversions: 2, hubspot_conversions: 1 }),
    row('inactive', 0),
    row('funded', 100),
  ];
  const previous = [row('sessions-only', 200), row('previous-only', 300)];
  assert.deepEqual(buildRows(current, previous).map(r => r.subCampaign), ['funded']);
});

test('filters after aggregation so funded rows retain all sessions, conversions and comparison metrics', () => {
  const current = [
    row('funded', 100, { clicks: 10, conversions: 3, hubspot_conversions: 1 }),
    row('funded', 0, { sessions: 25, engaged_sessions: 15, conversions: 2 }),
    row('small-spend', 0.01),
    row('higher-spend', 200),
  ];
  const previous = [row('funded', 50, { sessions: 10, conversions: 2, hubspot_conversions: 1 })];
  const result = buildRows(current, previous);
  assert.deepEqual(result.map(r => r.subCampaign), ['higher-spend', 'funded', 'small-spend']);
  const funded = result[1];
  for (const [key, expected] of Object.entries({ cost: 100, clicks: 10, sessions: 25, engagedSessions: 15, conversions: 5, hubspotFormFills: 1, productSubmittals: 4, prevCost: 50, prevSessions: 10, prevConversions: 2 })) {
    assert.equal(funded[key], expected, key);
  }
});

test('empty or entirely unfunded date windows return no subcampaign rows', () => {
  assert.deepEqual(buildRows([], []), []);
  assert.deepEqual(buildRows([row('unfunded', 0)], [row('past', 100)]), []);
});
