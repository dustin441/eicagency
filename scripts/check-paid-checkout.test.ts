import assert from 'node:assert/strict';
import test from 'node:test';
import { getPrivateSpartacoWrapups } from '../src/services/spartaco-private-wrapups';
import { paidConversionText, paidConversionMetricLabels } from '../src/lib/spartaco-paid-conversion-labels';

const fixture = {
  slug: 'synthetic-checkout', brand: 'Huskie', product: 'Synthetic', parentProduct: 'Synthetic',
  campaignGroupName: 'Synthetic', campaignNames: ['Synthetic'], sourceMediumPagePaths: ['/synthetic'],
  beforeStart: '2026-01-01', beforeEnd: '2026-01-28', campaignStart: '2026-01-29', campaignEnd: '2026-02-25',
  afterStart: '2026-02-26', afterEnd: '2026-03-25', status: 'Draft', executiveSummary: 'Synthetic',
  canClaim: [], cannotClaim: [], recommendations: [], caveats: [],
};
test('checkout is strictly optional and does not change the default report', () => {
  const original = process.env.SPARTACO_PRIVATE_WRAPUPS_JSON;
  try {
    process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([fixture]);
    assert.deepEqual(getPrivateSpartacoWrapups(), [fixture]);
    process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([{ ...fixture, paidConversionType: 'checkout' }]);
    assert.equal(getPrivateSpartacoWrapups()[0].paidConversionType, 'checkout');
    for (const value of ['lead', 'purchase', '', null, true, 4, ['checkout']]) {
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([{ ...fixture, paidConversionType: value }]);
      assert.throws(getPrivateSpartacoWrapups, /Invalid private saved report configuration/);
    }
  } finally {
    if (original === undefined) delete process.env.SPARTACO_PRIVATE_WRAPUPS_JSON;
    else process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = original;
  }
});
test('rendering labels preserve lead defaults and identify checkout actions, not people or sales', () => {
  for (const label of ['Tracked leads', 'Leads', 'Tracked Leads', 'Lead-focused results', 'Scheduled demos / tracked leads']) {
    assert.equal(paidConversionText(label), label);
    assert.equal(paidConversionText(label, 'checkout'), 'Checkout actions');
  }
  assert.equal(paidConversionText('CPL', 'checkout'), 'Cost per checkout action');
  assert.deepEqual(paidConversionMetricLabels(), undefined);
  assert.deepEqual(paidConversionMetricLabels('checkout'), { ad_conversions: 'Checkout actions', ad_cpl: 'Cost per checkout action' });
});
