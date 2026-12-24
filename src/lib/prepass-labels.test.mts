import assert from 'node:assert/strict';
import test from 'node:test';
import { prepassDisplayData, prepassText } from './prepass-labels.ts';

test('FD360 reads as Compliance, once', () => {
  assert.equal(prepassText('FD360'), 'Compliance');
  assert.equal(prepassText('FD360 + Compliance'), 'Compliance');
  assert.equal(prepassText('FD360 and Compliance campaigns'), 'Compliance campaigns');
  assert.equal(prepassText('PP_FD360_Compliance_Leads'), 'PP_Compliance_Leads');
  assert.equal(prepassText('PP | FT360 | Demo'), 'PP | Compliance | Demo');
  assert.equal(prepassText('ABM | Say Primer'), 'ABM | Say Primer');
  assert.equal(prepassText('FD360 leads fell; Compliance grew'), 'Compliance leads fell; Compliance grew');
});

test('codes, ids, links and real ad copy are untouched', () => {
  const input = { focus: 'FD360', name: 'FD360 Demo', campaignId: 'FD360-1', campaignIdentity: 'FD360 Demo',
    headline: 'Meet FD360', destinationUrl: 'https://x.com/FD360', lines: ['FD360 leads up', 'FD360'], n: 3, empty: null };
  assert.deepEqual(prepassDisplayData(input), { ...input, name: 'Compliance Demo', lines: ['Compliance leads up', 'FD360'] });
  assert.equal(input.name, 'FD360 Demo');
});
