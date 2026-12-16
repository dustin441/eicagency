import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Route contract checks complement authenticated production browser acceptance.
test('executive route guards source reads and makes the compact 90-day surface the default', async () => {
  const source = await readFile(new URL('../app/dashboard/durodyne/sales-pipeline/page.tsx', import.meta.url), 'utf8');
  assert.ok(source.indexOf("await requireClientAccess('durodyne')") < source.indexOf('await fetchDurolinePipelineSnapshot()'));
  assert.match(source, /const detailed = first\(params\.view\) === 'detail'/);
  assert.match(source, /const defaultRange = detailed \? durolineDefaultRangeSearch/);
  assert.match(source, /if \(!detailed\) return <DurolineExecutiveSummary snapshot=\{snapshot\} capturedAt=\{result\.capturedAt\} evaluatedAt=\{evaluatedAt\}/);
  assert.ok(source.indexOf('enrichReviewedBusinesses(result.snapshot.leads') < source.indexOf('return <DurolineExecutiveSummary'));
});

test('explicit operational view retains its scope when using filters and presets', async () => {
  const source = await readFile(new URL('../components/DurolineSalesPipelineClient.tsx', import.meta.url), 'utf8');
  assert.match(source, /type="hidden" name="view" value="detail"/);
  assert.match(source, /view=detail&range=all/);
  assert.match(source, /new URLSearchParams\(\{ \.\.\.preset, view: 'detail' \}\)/);
});
