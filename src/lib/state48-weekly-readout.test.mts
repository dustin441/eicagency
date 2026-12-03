import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapState48WeeklyReadout } from './state48-weekly-readout.ts';

const now = new Date('2026-12-03T12:00:00Z');
const row = {
  generated_at: '2026-11-30T12:00:00Z', week_of: '2026-11-30',
  period_start: '2026-11-23', period_end: '2026-11-29', status: 'approved',
  overall_story: 'Weekly story', wins: ['A win'], opportunities: ['An opportunity'],
  accomplishments: ['Completed'], focus_next_week: ['Next action'], execution_context: ['Context'],
};
test('maps the complete approved snapshot, independently of dashboard filters', () => {
  assert.deepEqual(mapState48WeeklyReadout(row, now), {
    generatedAt: row.generated_at, weekOf: row.week_of, periodStart: row.period_start,
    periodEnd: row.period_end, overallStory: row.overall_story, wins: row.wins,
    opportunities: row.opportunities, accomplishments: row.accomplishments,
    focusNextWeek: row.focus_next_week, executionContext: row.execution_context, budgetDirection: null, isStale: false,
  });
  assert.ok(mapState48WeeklyReadout({ ...row, status: 'published' }, now));
});
test('rejects absent, draft, rejected, or invalid dated snapshots', () => {
  for (const value of [null, undefined, {}, { ...row, status: 'draft' }, { ...row, status: 'rejected' }, { ...row, generated_at: 'invalid' }]) {
    assert.equal(mapState48WeeklyReadout(value, now), null);
  }
});
test('normalizes JSON arrays without exposing objects or empty items', () => {
  const result = mapState48WeeklyReadout({ ...row, wins: ['Valid', null, {}, 7, '  '], opportunities: null, accomplishments: 'not an array', execution_context: {} }, now)!;
  assert.deepEqual(result.wins, ['Valid']);
  assert.deepEqual(result.opportunities, []);
  assert.deepEqual(result.accomplishments, []);
  assert.deepEqual(result.executionContext, []);
});
const direction = {
  status: 'going_up', explanation: '  Follow the latest owner instruction.  ',
  instructed_at: '2026-12-01T09:30:00Z', instruction_comment_id: 'private-synthetic-comment',
};

for (const status of ['going_up', 'holding', 'going_down']) {
  test(`maps ${status} with only public direction fields`, () => {
    const result = mapState48WeeklyReadout({ ...row, raw_agent_output: { budget_direction: { ...direction, status }, private_notes: 'private-synthetic-note' } }, now)!;
    assert.deepEqual(result.budgetDirection, {
      status, explanation: direction.explanation.trim(), instructedAt: direction.instructed_at,
    });
    assert.equal(JSON.stringify(result).includes('private-synthetic'), false);
  });
}

test('does not invent holding for missing or invalid direction metadata', () => {
  const invalidDirections = [
    undefined, null, [], 'holding', {}, { ...direction, status: null },
    { ...direction, status: 'increase' }, { ...direction, status: 1 },
    { ...direction, explanation: '' }, { ...direction, explanation: '   ' },
    { ...direction, explanation: {} }, { ...direction, explanation: null },
    { ...direction, instructed_at: 'yesterday' }, { ...direction, instructed_at: 123 },
    { ...direction, instructed_at: '2026-02-30T09:30:00Z' },
    { ...direction, instructed_at: '2026-12-01' },
    { ...direction, instructed_at: undefined },
    { ...direction, instructed_at: '2026-12-01T24:00:00Z' },
    { ...direction, instructed_at: '2026-12-01T09:60:00Z' },
    { ...direction, instructed_at: '2026-12-01T09:30:00+99:00' },
  ];
  for (const budget_direction of invalidDirections) {
    const result = mapState48WeeklyReadout({ ...row, raw_agent_output: { budget_direction } }, now)!;
    assert.equal(result.budgetDirection, null, JSON.stringify(budget_direction));
    assert.equal(result.overallStory, row.overall_story);
  }
  for (const raw_agent_output of [null, [], 'invalid']) {
    assert.equal(mapState48WeeklyReadout({ ...row, raw_agent_output }, now)!.budgetDirection, null);
  }
});

test('accepts valid ISO offsets and leap dates', () => {
  for (const instructed_at of ['2026-12-01T09:30:00.123-07:00', '2028-02-29T09:30:00Z']) {
    const result = mapState48WeeklyReadout({ ...row, raw_agent_output: { budget_direction: { ...direction, instructed_at } } }, now)!;
    assert.equal(result.budgetDirection?.instructedAt, instructed_at);
  }
});

test('allows a null instruction date and never copies source identifiers', () => {
  const result = mapState48WeeklyReadout({ ...row, raw_agent_output: { budget_direction: { ...direction, instructed_at: null, instruction_comment_id: { unexpected: true } } } }, now)!;
  assert.deepEqual(result.budgetDirection, {
    status: 'going_up', explanation: direction.explanation.trim(), instructedAt: null,
  });
});

test('flags old generation and old reporting periods even if regenerated recently', () => {
  assert.equal(mapState48WeeklyReadout({ ...row, generated_at: '2026-11-20T00:00:00Z' }, now)!.isStale, true);
  assert.equal(mapState48WeeklyReadout({ ...row, period_end: '2026-11-01' }, now)!.isStale, true);
});
