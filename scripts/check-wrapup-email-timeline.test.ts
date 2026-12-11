import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

// Exercise the loader's actual timeline initialization without warehouse/network dependencies.
const source = readFileSync(new URL('../src/services/spartaco-product-wrapups.ts', import.meta.url), 'utf8');
const initializer = source.match(/  const fullWindowTimeSeries = ([\s\S]*?);\n  const landingPageGa4TimeSeries/);
assert.ok(initializer, 'loader timeline initialization must be exercised');
const isolated = source.replace(/^import .*;\n/gm, '') + `
export function timelineForTest(points, grain, emailDetails, emailSearchTerms) {
  const config = { beforeStart: '2025-01-01', afterEnd: '2025-03-31', campaignStart: '2025-02-04', campaignEnd: '2025-02-23', emailSearchTerms };
  const fullWindowData = { timeSeries: points, timeSeriesGrain: grain };
  return ${initializer[1]};
}
`;
const context = { module: { exports: {} as Record<string, Function> }, unstable_cache: (fn: Function) => fn };
runInNewContext(transformSync(isolated, { loader: 'ts', format: 'cjs' }).code, context);
const timeline = context.module.exports.timelineForTest;
const details = [
  { date: '2025-02-04', totalSent: 100, opens: 20, clicks: 4 },
  { date: '2025-02-09', totalSent: 50, opens: 10, clicks: 2 },
  { date: '2025-02-17', totalSent: 200, opens: 40, clicks: 8 },
];
const emailKeys = new Set(['email_total_sent', 'email_opens', 'email_clicks', 'email_open_rate', 'email_click_rate']);
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

for (const grain of ['week', 'day', 'month']) {
  test(`explicit email inventory replaces broad ${grain} email metrics on send dates only`, () => {
    const buckets = grain === 'week' ? ['2025-01-27', '2025-02-03', '2025-02-17', '2025-03-03']
      : grain === 'day' ? ['2025-01-27', '2025-02-04', '2025-02-17', '2025-03-03']
        : ['2025-01', '2025-02', '2025-03'];
    const points = buckets.map(bucket => ({ bucket, label: bucket, email_total_sent: 999, email_opens: 888,
      email_clicks: 777, email_open_rate: 88, email_click_rate: 77,
      ga4_sessions: 42, gsc_clicks: 13, social_impressions: 23, ad_cost: 7 }));
    const original = structuredClone(points);
    const result = timeline(points, grain, details, ['Synthetic exact send']);
    const expected = new Map(grain === 'week' ? [['2025-02-03', [150, 30, 6]], ['2025-02-17', [200, 40, 8]]]
      : grain === 'day' ? [['2025-02-04', [100, 20, 4]], ['2025-02-09', [50, 10, 2]], ['2025-02-17', [200, 40, 8]]]
        : [['2025-02', [350, 70, 14]]]);
    for (const point of result) {
      const [sent, opens, clicks] = expected.get(point.bucket) ?? [0, 0, 0];
      assert.deepEqual([point.email_total_sent, point.email_opens, point.email_clicks], [sent, opens, clicks], point.bucket);
      assert.equal(point.email_open_rate, sent ? opens / sent : 0);
      assert.equal(point.email_click_rate, sent ? clicks / sent : 0);
    }
    // Compare every non-email metric to the legacy loader, including paid-window zeroing.
    const legacy = timeline(points, grain, details, undefined);
    for (let i = 0; i < result.length; i++) {
      const withoutEmail = (point: Record<string, unknown>) => Object.fromEntries(Object.entries(point).filter(([key]) => !emailKeys.has(key)));
      assert.deepEqual(plain(withoutEmail(result[i])), plain(withoutEmail(legacy[i])));
    }
    assert.deepEqual(points, original, 'must not mutate input points');
    for (const key of ['email_total_sent', 'email_opens', 'email_clicks']) {
      assert.equal(result.reduce((sum: number, point: Record<string, number>) => sum + point[key], 0),
        key === 'email_total_sent' ? 350 : key === 'email_opens' ? 70 : 14);
    }
  });
}

test('explicit scope with no sends zeros all emails; absent or empty scope preserves legacy fallback', () => {
  const points = [{ bucket: '2025-02-03', email_total_sent: 99, email_opens: 11, email_clicks: 3 }];
  const scoped = timeline(points, 'week', [], ['Synthetic exact send']);
  assert.ok(scoped.every((point: Record<string, number>) => point.email_total_sent === 0 && point.email_opens === 0 && point.email_clicks === 0));
  for (const scope of [undefined, []]) {
    const legacy = timeline(points, 'week', details, scope);
    const point = legacy.find((row: Record<string, string>) => row.bucket === '2025-02-03');
    assert.deepEqual([point.email_total_sent, point.email_opens, point.email_clicks], [99, 11, 3]);
  }
});
