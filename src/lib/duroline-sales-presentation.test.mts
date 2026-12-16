import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as presentation from './duroline-sales-presentation.ts';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('presentation renders independent trend, honest empty evidence, and actionable sales ask', async () => {
  const { default: Presentation } = await import('../components/DurolineSalesPresentation.tsx');
  const html = renderToStaticMarkup(createElement(Presentation, { allLeads: [], cohortLeads: [], evaluatedAt: '2026-12-16T12:00:00Z', cohortLabel: 'Selected cohort: last 30 days' }));
  for (const text of ['The sales opportunity', 'Last 90 days', 'Independent of selected cohort', 'Annual buying potential', 'Company/email evidence', 'N/A', 'Evidence unavailable', 'Agree the sales play', 'tracking or handoff gap', 'not unique buyers', 'not verified purchases']) assert.ok(html.includes(text), text);
});

test('broad trade evidence leads with direct plus adjacent across submitted and reviewed evidence', async () => {
  const { default: Presentation } = await import('../components/DurolineSalesPresentation.tsx');
  const base = { id: 'synthetic', name: 'Synthetic fixture', contactId: null, stage: 'New', status: 'open', updatedAt: null, quality: false, mmcDealIds: [], matchStatus: 'unmatched' as const, createdAt: '2026-12-01' };
  const full = (field: string, value: string) => ({ ...base, industryEvidenceAvailable: true, industryFields: [{ field, value }] });
  const cohort = [full('company', 'HVAC'), full('company', 'Plumbing'), full('firstName', 'Mechanical Services'), full('message', 'Refrigeration'),
    { ...full('company', 'Ordinary'), reviewedBusinessEvidence: { category: 'adjacent' as const, description: 'Reviewed electrical contractor', sourceUrl: 'https://example.com' } },
    full('company', 'Air Services'), full('company', 'Ordinary'), { ...base, createdAt: null }];
  const html = renderToStaticMarkup(createElement(Presentation, { allLeads: [...cohort, full('company', 'HVAC')], cohortLeads: cohort, evaluatedAt: '2026-12-16T12:00:00Z', cohortLabel: 'Exact selected cohort' }));
  assert.match(html, /5 of 8 all cohort opportunities/);
  assert.match(html, /62.5%/);
  assert.match(html, /Direct HVAC\/R or mechanical: 3/);
  assert.match(html, /Adjacent trades: 2/);
  assert.match(html, /Possible air or service signals: 1/);
  assert.match(html, /not confirmed qualification or purchase/);
  assert.ok(html.indexOf('Relevant or adjacent trade audience') < html.indexOf('Annual buying potential'));
  const supporting = html.match(/<details[^>]*>[\s\S]*?<\/details>/)?.[0];
  assert.ok(supporting && !supporting.startsWith('<details open'));
  assert.match(supporting, /Supporting breakout: Company\/email evidence/);
  assert.match(supporting, /1 of 8 all cohort opportunities/);
  assert.match(html, /Exact selected cohort/);
});

test('annual ranges normalize without overlapping boundaries or guessing ambiguous answers', () => {
  for (const answer of ['<50', 'Less than 50', 'Under 50', '0–49', 'Less than 50 line sets per year']) assert.equal(presentation.normalizeAnnualPurchases(answer), 'under50', answer);
  for (const answer of ['50-150', '50 – 150', '50 to 150', '50—150 line sets annually']) assert.equal(presentation.normalizeAnnualPurchases(answer), '50to150', answer);
  for (const answer of ['150+', '150 or more', 'More than 150', 'Over 150']) assert.equal(presentation.normalizeAnnualPurchases(answer), '150plus', answer);
  for (const answer of ['150', '50', '0-50', '50-150 or 150+', 'about 200', 'unknown']) assert.equal(presentation.normalizeAnnualPurchases(answer), 'unrecognized', answer);
  assert.equal(presentation.normalizeAnnualPurchases('  '), 'missing');
});

test('annual summary separates nonresponse, unavailable evidence, and unrecognized answers', () => {
  const summary = presentation.summarizeAnnualPurchases([
    ...['<50', '50–150', '150+', 'strange', ''].map(annualLineSetPurchases => ({ annualLineSetPurchases, annualLineSetEvidenceAvailable: true })),
    {}, { annualLineSetPurchases: '150+', annualLineSetEvidenceAvailable: false },
  ]);
  assert.deepEqual(summary.buckets, { under50: 1, '50to150': 1, '150plus': 1 });
  assert.equal(summary.recognized, 3);
  assert.equal(summary.answered, 4);
  assert.equal(summary.missing, 1);
  assert.equal(summary.unavailable, 2);
  assert.equal(summary.unrecognized, 1);
  assert.equal(summary.fiftyPlus, 2);
  assert.equal(summary.fiftyPlusRespondentPercentage, 2 / 3 * 100);
  assert.equal(summary.fiftyPlusCohortPercentage, 2 / 7 * 100);
  assert.equal(presentation.summarizeAnnualPurchases([]).fiftyPlusRespondentPercentage, null);
  assert.equal(presentation.summarizeAnnualPurchases([]).fiftyPlusCohortPercentage, null);
});

test('company/email numerator excludes names, form, adjacent, and reviewed-web signals and counts each opportunity once', () => {
  const field = (field: string, value: string) => ({ field, value });
  const full = (industryFields: Array<{ field: string; value: string }>) => ({ industryEvidenceAvailable: true, industryFields });
  const leads = [full([field('company', 'HVAC'), field('email', 'a@mechanical.com')]), full([field('email', 'a@refrigeration.com')]),
    full([field('firstName', 'HVAC')]), full([field('message', 'HVAC')]), full([field('company', 'Plumbing')]),
    { ...full([field('company', 'Ordinary')]), reviewedBusinessEvidence: { category: 'direct' as const, description: 'HVAC', sourceUrl: 'https://example.com' } },
    {}, { companyEvidenceAvailable: true, companyName: 'Mechanical Pros' }];
  const summary = presentation.summarizeCompanyEmailSignals(leads);
  assert.equal(summary.signal, 3);
  assert.equal(summary.total, 8);
  assert.equal(summary.percentage, 3 / 8 * 100);
  assert.equal(summary.unavailable, 1);
  assert.equal(presentation.summarizeCompanyEmailSignals([]).percentage, null);
});

test('trend uses three chronological inclusive UTC 30-day windows independent of a selected cohort', () => {
  const evaluatedAt = '2026-12-16T12:00:00Z';
  const leads = ['2026-09-18T00:00:00Z', '2026-10-17T23:59:59Z', '2026-10-18T00:00:00Z', '2026-11-16T23:59:59Z', '2026-11-17T00:00:00Z', '2026-12-16T11:59:59Z', '2026-12-16T13:00:00Z', '2026-09-17T23:59:59Z', 'invalid', null].map(createdAt => ({ createdAt }));
  const trend = presentation.buildNinetyDayTrend(leads, evaluatedAt);
  assert.deepEqual(trend.windows.map(window => [window.start, window.end, window.count]), [
    ['2026-09-18', '2026-10-17', 2], ['2026-10-18', '2026-11-16', 2], ['2026-11-17', '2026-12-16', 2],
  ]);
  assert.equal(trend.changePercentage, 0);
  assert.equal(trend.total, 6);
  assert.equal(presentation.buildNinetyDayTrend([], evaluatedAt).changePercentage, null);
  assert.equal(presentation.buildNinetyDayTrend([], 'invalid').windows.length, 0);
});
