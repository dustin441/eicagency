import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { getPrivateSpartacoWrapups } from '../src/services/spartaco-private-wrapups';
import { getSpartacoWrapups } from '../src/services/spartaco-product-wrapups';

const compressed = (raw: string) => `gzip-base64:${gzipSync(raw).toString('base64')}`;
const original = process.env.SPARTACO_PRIVATE_WRAPUPS_JSON;
const fixture = {
  slug: 'synthetic-report', brand: 'Huskie', product: 'Synthetic product', parentProduct: 'Synthetic product',
  campaignGroupName: 'Synthetic campaign', campaignNames: ['Synthetic campaign'], sourceMediumPagePaths: ['/synthetic'],
  beforeStart: '2026-01-01', beforeEnd: '2026-01-28', campaignStart: '2026-01-29', campaignEnd: '2026-02-25',
  afterStart: '2026-02-26', afterEnd: '2026-03-25', status: 'Draft', executiveSummary: 'Synthetic summary',
  canClaim: [], cannotClaim: [], recommendations: [], caveats: [],
};
test('private configuration is validated, additive, and fails closed without leaking its content', () => {
  try {
    delete process.env.SPARTACO_PRIVATE_WRAPUPS_JSON;
    const baseline = getSpartacoWrapups();
    assert.deepEqual(getPrivateSpartacoWrapups(), []);
    process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([fixture]);
    assert.deepEqual(getPrivateSpartacoWrapups(), [fixture]);
    assert.equal(getSpartacoWrapups().length, baseline.length + 1);
    const blended = {...fixture, paidMetricsSource:'campaign_with_meta_ads', includeLeadCampaignPurchases:true, includeSalesCampaignLeads:true, paidRevenueSpendScope:'all_paid'};
    process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([blended]);
    assert.deepEqual(getPrivateSpartacoWrapups(), [blended]);
    for (const metaLeadCaptureType of ['website', 'instant_form']) {
      const classified = {...fixture, metaLeadCaptureType};
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([classified]);
      assert.deepEqual(getPrivateSpartacoWrapups(), [classified]);
    }
    for (const metaLeadCaptureType of ['unsupported', '', null, true, 1, ['website']]) {
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([{...fixture, metaLeadCaptureType}]);
      assert.throws(getPrivateSpartacoWrapups, {message:'Invalid private saved report configuration'});
    }
    for (const metaLeadCaptureType of ['website', 'instant_form']) {
      const reports = [{...blended, metaLeadCaptureType, executiveSummary: 'Synthetic Unicode café ✓', socialProductNames: ['Synthetic exact product']}];
      const json = JSON.stringify(reports);
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = json;
      const plain = getPrivateSpartacoWrapups();
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = compressed(json);
      const decoded = getPrivateSpartacoWrapups();
      assert.deepEqual(decoded, plain);
      assert.deepEqual(decoded, reports);
      assert.strictEqual(getPrivateSpartacoWrapups(), decoded);
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = json;
      assert.deepEqual(getPrivateSpartacoWrapups(), reports);
    }
    const validGzip = gzipSync(JSON.stringify([fixture]));
    const corruptGzip = Buffer.from(validGzip);
    corruptGzip[corruptGzip.length - 8] ^= 1;
    for (const raw of [
      'gzip-base64:', 'gzip-base64:!!!!', 'gzip-base64:Zg', 'gzip-base64:Zh==',
      'gzip-base64:AA=A', 'gzip-base64:====', 'gzip-base64:AA-_',
      `${compressed('[]')}\n`, `${compressed('[]')}!`,
      `gzip-base64:${Buffer.from('not gzip').toString('base64')}`,
      `gzip-base64:${validGzip.subarray(0, -1).toString('base64')}`,
      `gzip-base64:${corruptGzip.toString('base64')}`,
      compressed(' '.repeat(1024 * 1024) + '[]'),
      compressed('synthetic invalid JSON'), compressed('{}'),
      compressed(JSON.stringify([fixture, fixture])),
      compressed(JSON.stringify([{...fixture, unexpected: 'synthetic secret'}])),
      compressed(JSON.stringify([{...fixture, metaLeadCaptureType: 'unsupported'}])),
    ]) {
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = raw;
      assert.throws(getPrivateSpartacoWrapups, {message:'Invalid private saved report configuration'});
    }
    // [] deliberately opts out of unverified social, rather than inheriting product rows.
    for (const socialPostIds of [[], ['synthetic-post:1', 'synthetic-post_2'], Array.from({ length: 500 }, (_, i) => `synthetic-${i}`), ['x'.repeat(256)]]) {
      const reports = [{...fixture, socialProductNames: ['Synthetic exact product'], socialPostIds}];
      for (const raw of [JSON.stringify(reports), compressed(JSON.stringify(reports))]) {
        process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = raw;
        assert.deepEqual(getPrivateSpartacoWrapups(), reports);
      }
    }
    for (const socialPostIds of [null, 'synthetic-post', [1], [''], ['   '], [' synthetic-post'], ['synthetic-post '], ['synthetic\npost'], ['x'.repeat(257)], ['duplicate', 'duplicate'], Array.from({ length: 501 }, (_, i) => `synthetic-${i}`)]) {
      for (const raw of [JSON.stringify([{...fixture, socialPostIds}]), compressed(JSON.stringify([{...fixture, socialPostIds}]))]) {
        process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = raw;
        assert.throws(getPrivateSpartacoWrapups, {message:'Invalid private saved report configuration'});
      }
    }
    // Dates are opt-in, only for explicitly selected IDs. Partial maps retain stored dates.
    for (const socialPostDates of [{}, { a: '2024-02-29' }, { a: '2026-01-01', b: '2026-03-25' }]) {
      const reports = [{ ...fixture, socialPostIds: ['a', 'b'], socialPostDates }];
      for (const raw of [JSON.stringify(reports), compressed(JSON.stringify(reports))]) {
        process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = raw;
        assert.deepEqual(getPrivateSpartacoWrapups(), reports);
      }
    }
    for (const invalid of [
      { socialPostDates: {} },
      { socialPostIds: [], socialPostDates: { a: '2026-01-01' } },
      ...[null, [], '2026-01-01', { unknown: '2026-01-01' }, { a: '2026-02-29' },
        { a: '2026-02-30' }, { a: '2026-13-01' }, { a: '2026-1-01' }, { a: 20260101 }]
        .map(socialPostDates => ({ socialPostIds: ['a'], socialPostDates })),
    ]) {
      for (const raw of [JSON.stringify([{ ...fixture, ...invalid }]), compressed(JSON.stringify([{ ...fixture, ...invalid }]))]) {
        process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = raw;
        assert.throws(getPrivateSpartacoWrapups, { message: 'Invalid private saved report configuration' });
      }
    }
    const scopedSocial = {...fixture, socialProductNames: ['Synthetic exact product']};
    process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([scopedSocial]);
    assert.deepEqual(getPrivateSpartacoWrapups(), [scopedSocial]);
    for (const socialProductNames of [[], [''], 'Synthetic exact product']) {
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([{...fixture, socialProductNames}]);
      assert.throws(getPrivateSpartacoWrapups, {message:'Invalid private saved report configuration'});
    }
    for (const invalid of [{paidMetricsSource:'unsupported'}, {includeLeadCampaignPurchases:'true'}, {paidRevenueSpendScope:'sales_only'}]) {
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([{...fixture, ...invalid}]);
      assert.throws(getPrivateSpartacoWrapups, {message:'Invalid private saved report configuration'});
    }
    for (const raw of ['private invalid JSON', '{}', JSON.stringify([{...fixture, campaignNames: []}]), JSON.stringify([{...fixture, afterEnd:'2026-02-30'}]), JSON.stringify([{...fixture, afterStart:fixture.campaignStart}]), JSON.stringify([fixture, fixture]), JSON.stringify([{...fixture, unexpected:'confidential'}])]) {
      process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = raw;
      assert.throws(getPrivateSpartacoWrapups, {message:'Invalid private saved report configuration'});
    }
    process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = JSON.stringify([{...fixture, slug:baseline[0].slug}]);
    assert.throws(getSpartacoWrapups, {message:'Invalid saved report configuration'});
  } finally {
    if (original === undefined) delete process.env.SPARTACO_PRIVATE_WRAPUPS_JSON;
    else process.env.SPARTACO_PRIVATE_WRAPUPS_JSON = original;
  }
});
