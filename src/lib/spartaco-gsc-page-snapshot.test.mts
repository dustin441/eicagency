import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateGscPageSnapshot, pageMetrics } from './spartaco-gsc-page-snapshot.ts';
const scope = { brand: 'Jameson', beforeStart: '2026-01-01', beforeEnd: '2026-01-02', campaignStart: '2026-01-03', campaignEnd: '2026-01-04', afterStart: '2026-01-05', afterEnd: '2026-01-06', gscPageUrls: ['https://example.com/lp/'] };
const snapshot = { windows: { beforeStart: scope.beforeStart, beforeEnd: scope.beforeEnd, campaignStart: scope.campaignStart, campaignEnd: scope.campaignEnd, afterStart: scope.afterStart, afterEnd: scope.afterEnd }, source: 'gsc_search_analytics', dataState: 'final', dimensions: ['date', 'page'], searchType: 'web', aggregationType: 'byPage', property: 'sc-domain:example.com', brand: 'Jameson', startDate: scope.beforeStart, endDate: scope.afterEnd, pageUrls: scope.gscPageUrls, fetchedAt: '2026-01-10T00:00:00Z', receipt: 'private-receipt-123', complete: true, rows: [{ date: '2026-01-03', page: scope.gscPageUrls[0], clicks: 1, impressions: 4, position: 2 }, { date: '2026-01-04', page: scope.gscPageUrls[0], clicks: 1, impressions: 6, position: 7 }] };
test('native page totals replace query-visible totals without changing keyword count', () => {
 const config = { ...scope, gscPageMetricsSnapshot: snapshot };
 validateGscPageSnapshot(config);
 assert.deepEqual(pageMetrics(config, '2026-01-03', '2026-01-04'), { gsc_clicks: 2, gsc_impressions: 10, gsc_ctr: 0.2, gsc_avg_position: 5 });
 assert.deepEqual(pageMetrics(config, '2026-01-05', '2026-01-06'), { gsc_clicks: 0, gsc_impressions: 0, gsc_ctr: 0, gsc_avg_position: 0 });
 assert.equal(pageMetrics(scope, scope.beforeStart, scope.afterEnd), null);
});
test('rejects changed middle period boundaries even if outer dates match', () => {
 assert.throws(() => validateGscPageSnapshot({ ...scope, beforeEnd: '2026-01-03', campaignStart: '2026-01-04', gscPageMetricsSnapshot: snapshot }));
});
test('rejects invalid native rows, provenance and scope', () => {
 for (const patch of [
   { dataState: 'all' }, { complete: false }, { brand: 'Ronin' }, { receipt: '' },
   { startDate: '2025-12-31' }, { pageUrls: ['https://example.com/other/'] },
   { property: 'sc-domain:another.example.com' },
   { rows: [snapshot.rows[0], snapshot.rows[0]] },
   { rows: [{ ...snapshot.rows[0], date: '2026-01-07' }] },
   { rows: [{ ...snapshot.rows[0], clicks: 5 }] },
   { rows: [{ ...snapshot.rows[0], impressions: -1 }] },
   { rows: [{ ...snapshot.rows[0], position: NaN }] },
   { rows: [{ ...snapshot.rows[0], page: 'https://example.com/other/' }] },
 ]) assert.throws(() => validateGscPageSnapshot({ ...scope, gscPageMetricsSnapshot: { ...snapshot, ...patch } }));
});
