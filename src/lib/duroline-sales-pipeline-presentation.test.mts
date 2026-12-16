import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';
import type { DurolineLead, DurolinePipelineSnapshot } from './duroline-pipeline-types.ts';

const pipelineModule = await tsImport('../components/DurolineSalesPipelineClient.tsx', import.meta.url);
const Pipeline = pipelineModule.default.default ?? pipelineModule.default;
const evaluatedAt = '2026-12-16T12:00:00Z';
const lead = (id: string, createdAt: string | null, answer: string, company: string): DurolineLead => ({
  id, createdAt, name: `Fixture ${id}`, contactId: null, stage: 'New', status: 'open', updatedAt: null,
  quality: false, mmcDealIds: [], matchStatus: 'unmatched',
  annualLineSetPurchases: answer, annualLineSetEvidenceAvailable: true,
  industryEvidenceAvailable: true, industryFields: [{ field: 'company', value: company }],
});
const snapshot: DurolinePipelineSnapshot = {
  schemaVersion: 1, capturedAt: '2026-12-15T09:00:00Z', ghlLocationId: 'fixture', ghlPipelineId: 'fixture',
  mmcOrganizationId: 1, mmcFunnelId: 1, deals: [], qualityStages: [], stageDefinitions: [], warnings: [], entryStage: null,
  leads: [
    lead('earlier', '2026-10-01T12:00:00Z', '150+', 'Fixture HVAC'),
    lead('prior', '2026-11-01T12:00:00Z', '150+', 'Fixture HVAC'),
    lead('selected-signal', '2026-12-16T11:00:00Z', '50-150', 'Fixture HVAC'),
    lead('selected-other', '2026-12-01T12:00:00Z', 'Less than 50', 'Fixture Ordinary'),
    lead('undated', null, '150+', 'Fixture HVAC'),
  ],
};
const render = (start: string, end: string, input = snapshot) => {
  const html = renderToStaticMarkup(createElement(Pipeline, { snapshot: input, capturedAt: input.capturedAt, evaluatedAt, start, end }));
  const section = html.match(/<section id="sales-opportunity"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section, 'real parent must render the sales opportunity section, not only its navigation link');
  for (const panel of ['sales-trend-title', 'Annual buying potential', 'Company/email evidence', 'Agree the sales play']) assert.ok(section.includes(panel), panel);
  assert.ok(html.indexOf('id="sales-opportunity"') < html.indexOf('id="demand-snapshot"'));
  return section;
};

test('real parent renders full-snapshot trend with server clock and date-cohort evidence panels', () => {
  const section = render('2026-12-01', '2026-12-16');
  assert.match(section, />4 opportunities</);
  assert.match(section, /2026-09-18/);
  assert.match(section, /through 2026-12-16T12:00:00Z/);
  assert.match(section, /Lead-created cohort: 2026-12-01 through 2026-12-16 \(UTC, inclusive\)/);
  assert.match(section, /1 of 2 recognized respondents/);
  assert.match(section, /1 of 2 all cohort opportunities/);
  assert.match(section, />50%<\/p>/);
  assert.match(section, /unaffected by owner, category or table search/);
});

test('real parent keeps broad evidence cohort-scoped and strict company/email supporting only', () => {
  const input = { ...snapshot, leads: [
    lead('outside', '2026-11-01T12:00:00Z', '150+', 'HVAC'),
    lead('direct', '2026-12-01T12:00:00Z', '150+', 'HVAC'),
    lead('adjacent', '2026-12-02T12:00:00Z', '<50', 'Plumbing'),
    { ...lead('name', '2026-12-03T12:00:00Z', '<50', ''), industryFields: [{ field: 'lastName', value: 'Mechanical Services' }] },
    { ...lead('reviewed', '2026-12-04T12:00:00Z', '<50', 'Ordinary'), reviewedBusinessEvidence: { category: 'direct' as const, description: 'Reviewed HVAC business', sourceUrl: 'https://example.com' } },
    lead('possible', '2026-12-05T12:00:00Z', '<50', 'Air Services'),
  ] };
  const section = render('2026-12-01', '2026-12-16', input);
  assert.match(section, /4 of 5 all cohort opportunities/);
  assert.match(section, /Direct HVAC\/R or mechanical: 3/);
  assert.match(section, /Adjacent trades: 1/);
  assert.match(section, /Possible air or service signals: 1/);
  assert.match(section, />6 opportunities</);
  assert.ok(section.indexOf('Relevant or adjacent trade audience') < section.indexOf('Annual buying potential'));
  const supporting = section.match(/<details[^>]*>[\s\S]*?<\/details>/)?.[0];
  assert.ok(supporting);
  assert.match(supporting, /1 of 5 all cohort opportunities/);
  assert.doesNotMatch(supporting, /<details[^>]*\bopen/);
});

test('real parent labels all-time, open-ended and invalid-date fallback cohorts accurately', () => {
  for (const [start, end, label, numerator, denominator] of [
    ['', '', 'All-time leads · latest current state.', 4, 5],
    ['2026-12-01', '', 'Lead-created cohort: 2026-12-01 through latest (UTC, inclusive)', 1, 2],
    ['', '2026-11-30', 'Lead-created cohort: earliest through 2026-11-30 (UTC, inclusive)', 2, 2],
    ['invalid', '2026-12-16', 'All-time leads · latest current state.', 4, 5],
    ['2026-12-16', '2026-12-01', 'All-time leads · latest current state.', 4, 5],
  ] as const) {
    const section = render(start, end);
    assert.ok(section.includes(label), label);
    assert.ok(section.includes(`${numerator} of ${denominator} recognized respondents`));
    assert.ok(section.includes(`${numerator} of ${denominator} all cohort opportunities`));
    assert.match(section, />4 opportunities</, 'trend must remain independent of cohort');
  }
});
