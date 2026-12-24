import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeAuritReadout } from './aurit-reporting-readout.ts';

// Synthetic reporting prose only; no customer records or authenticated snapshots.
const readout = () => ({
  overallStory: 'Completed form fills improved.',
  wins: ['Website leads improved.'],
  opportunities: ['Review creative variety.'],
  accomplishments: ['Published approved creative.'],
  focusNextWeek: ['Review CPL.'],
  executionContext: ['Reporting coverage is unchanged.'],
  periodStart: 'synthetic-period',
  metadata: { source: 'synthetic' },
});

const fields = ['wins', 'opportunities', 'accomplishments', 'focusNextWeek', 'executionContext'] as const;

const excluded = [
  'Form Starts', 'form_start', 'form_starts', 'form_start(s)', 'form-started',
  'Consultation Form Started', 'offsite_conversion.custom.Consultation Form Started',
  'custom_event_form_start', 'formStart', 'FORM—STARTS', 'form‑started',
  'start-to-fill rate', 'start_to_fill_rate', 'start to fill rates',
  'START–TO–FILL', 'start−to−fill', 'start\u00a0to\u00a0fill',
  'start\u200bto\u200bfill', 'start → fill', 'start ➜ fill', 'start -> fill',
  'completion rate', 'form completion rates', 'completion_rate',
  'completion‑rate', 'Completion Ratio', 'completion percentage',
];

for (const phrase of excluded) {
  test(`removes excluded reference ${JSON.stringify(phrase)} from every narrative field`, () => {
    const input = readout();
    input.overallStory = `Synthetic ${phrase} improved.`;
    for (const field of fields) input[field] = [`Synthetic ${phrase} improved.`];
    const output = sanitizeAuritReadout(input);
    assert.ok(output);
    assert.equal(output.overallStory, '');
    for (const field of fields) assert.deepEqual(output[field], []);
  });
}

test('preserves safe completed-form, lead, CPL, and ordinary start language verbatim', () => {
  const input = readout();
  const safe = [
    'Start the creative review.', 'The campaign starts next week.',
    'Completed form fills increased.', 'Submitted forms improved.',
    'Website leads rose; CPL decreased.', 'Reform starts with listening.',
    'The platform started reporting.', 'An incomplete form needs review.',
  ];
  input.overallStory = safe.join(' ');
  for (const field of fields) input[field] = [...safe];
  assert.deepEqual(sanitizeAuritReadout(input), input);
});

test('accepts null and retains an intentionally empty readout without inventing prose', () => {
  assert.equal(sanitizeAuritReadout(null), null);
  const input = readout();
  input.overallStory = '';
  for (const field of fields) input[field] = [];
  assert.deepEqual(sanitizeAuritReadout(input), input);
});

test('preserves independently separable safe story sentences without rewriting them', () => {
  const input = readout();
  input.overallStory = 'Completed fills improved. Form starts rose. Review CPL next week.';
  assert.equal(sanitizeAuritReadout(input)?.overallStory, 'Completed fills improved. Review CPL next week.');
  input.overallStory = 'Form starts rose. Completed fills improved. Completion rate rose.';
  assert.equal(sanitizeAuritReadout(input)?.overallStory, 'Completed fills improved.');
});

test('suppresses inseparable or ambiguous mixed stories rather than salvaging clauses or figures', () => {
  for (const overallStory of [
    'Completed fills improved; form starts rose.',
    'Completed fills improved — form starts rose.',
    'Form starts rose vs. Completed fills.',
    'Form starts: 12. 6 fills.',
    'Form. Starts rose.',
    'Form starts rose. completion rate improved.',
  ]) {
    assert.equal(sanitizeAuritReadout({ ...readout(), overallStory })?.overallStory, '');
  }
});

test('fails closed for contaminated stories when sentence segmentation is unavailable', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Intl, 'Segmenter');
  try {
    Object.defineProperty(Intl, 'Segmenter', { configurable: true, value: undefined });
    const input = readout();
    input.overallStory = 'Completed fills improved. Form starts rose.';
    assert.equal(sanitizeAuritReadout(input)?.overallStory, '');
    assert.equal(sanitizeAuritReadout(readout())?.overallStory, readout().overallStory);
  } finally {
    if (descriptor) Object.defineProperty(Intl, 'Segmenter', descriptor);
    else Reflect.deleteProperty(Intl, 'Segmenter');
  }
});

test('is idempotent and serialized output contains only surviving narrative', () => {
  const input = readout();
  input.overallStory = 'Completed fills improved. Form starts rose.';
  for (const field of fields) input[field].push('Consultation Form Started increased.');
  const output = sanitizeAuritReadout(input);
  assert.deepEqual(sanitizeAuritReadout(output), output);
  const serialized = JSON.stringify(output);
  assert.doesNotMatch(serialized, /form starts|Consultation Form Started/i);
  assert.match(serialized, /Completed fills improved/);
});

test('removes dependent start-count sentences from an otherwise useful summary', () => {
  const input = readout();
  input.overallStory = 'Completed form fills improved. The start-to-fill rate used form starts. Because fills exceeded starts, verify the event. CPL decreased.';
  const output = sanitizeAuritReadout(input);
  assert.equal(output?.overallStory, 'Completed form fills improved. CPL decreased.');
});

test('drops entire contaminated bullets from every array without mutating safe content or metadata', () => {
  const input = readout();
  for (const field of fields) {
    input[field] = ['Keep this completed-form result.', 'Safe claim; form starts increased.', 'Review CPL.'];
    Object.freeze(input[field]);
  }
  Object.freeze(input);
  const output = sanitizeAuritReadout(input);
  assert.ok(output);
  for (const field of fields) {
    assert.deepEqual(output[field], ['Keep this completed-form result.', 'Review CPL.']);
    assert.equal(input[field].length, 3);
  }
  assert.equal(output.overallStory, input.overallStory);
  assert.equal(output.periodStart, input.periodStart);
  assert.equal(output.metadata, input.metadata);
});
