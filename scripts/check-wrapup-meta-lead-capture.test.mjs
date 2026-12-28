import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/services/spartaco-product-wrapups.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(`${source}\nexports.breakdown = buildLeadCaptureBreakdown;`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const cjsModule = { exports: {} };
vm.runInNewContext(compiled, {
  module: cjsModule, exports: cjsModule.exports,
  require: id => id === 'next/cache' ? { unstable_cache: fn => fn } : {},
});
const breakdown = (...args) => JSON.parse(JSON.stringify(cjsModule.exports.breakdown(...args)));
const row = (campaign = '[LEAD] Synthetic campaign', channel = 'Meta', type = 'LEAD') => ({
  campaign_name: campaign, ad_channel: channel, type,
  ad_impressions: 100, ad_clicks: 10, ad_cost: 12, ad_conversions: 3,
});

test('website override classifies plain LEAD Meta rows without changing metrics', () => {
  const baseline = breakdown([row()]);
  const actual = breakdown([row()], false, 'website');
  assert.equal(actual[0].key, 'meta_website_conversions');
  assert.equal(actual[0].label, 'Meta Website Conversions');
  assert.match(actual[0].description, /website conversions, not native instant-form leads/);
  for (const field of ['impressions', 'clicks', 'cost', 'leads', 'cpl', 'campaigns']) {
    assert.deepEqual(actual[0][field], baseline[0][field]);
  }
});

test('instant-form override wins over website naming and stays report-local', () => {
  const data = [row('[WEBSITE LEAD] Synthetic campaign')];
  assert.equal(breakdown(data, false, 'instant_form')[0].label, 'Facebook Lead Ads');
  assert.equal(breakdown(data)[0].label, 'Meta Website Conversions');
  assert.equal(breakdown([row()])[0].label, 'Facebook Lead Ads');
});

test('override does not classify Google or unknown channels as Meta', () => {
  for (const override of ['website', 'instant_form']) {
    assert.equal(breakdown([row('[LEAD] Synthetic search', 'Google')], false, override)[0].key, 'onsite_google_ads');
    assert.equal(breakdown([row('[LEAD] Synthetic unknown', '')], false, override)[0].key, 'other_paid');
  }
});

test('default classification and Sales opt-in remain unchanged', () => {
  assert.equal(breakdown([row()])[0].key, 'facebook_lead_ads');
  const website = breakdown([row('[WEBSITE LEAD] Synthetic campaign')]);
  assert.equal(website[0].key, 'facebook_lead_ads');
  assert.equal(website[0].label, 'Meta Website Conversions');
  assert.deepEqual(breakdown([row('[SALES] Synthetic campaign', 'Meta', 'SALES')], false, 'website'), []);
  assert.equal(breakdown([row('[SALES] Synthetic campaign', 'Meta', 'SALES')], true, 'website')[0].key, 'meta_website_conversions');
});

test('loader threads the report-specific override into breakdown', () => {
  assert.match(source, /buildLeadCaptureBreakdown\(duringCampaignAdRows, config\.includeSalesCampaignLeads, config\.metaLeadCaptureType\)/);
});
