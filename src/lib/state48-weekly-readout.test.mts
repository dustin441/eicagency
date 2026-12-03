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
    focusNextWeek: row.focus_next_week, executionContext: row.execution_context, isStale: false,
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
test('flags old generation and old reporting periods even if regenerated recently', () => {
  assert.equal(mapState48WeeklyReadout({ ...row, generated_at: '2026-11-20T00:00:00Z' }, now)!.isStale, true);
  assert.equal(mapState48WeeklyReadout({ ...row, period_end: '2026-11-01' }, now)!.isStale, true);
});
