import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';
import { mapState48WeeklyReadout } from '../lib/state48-weekly-readout.ts';

const insightsModule = await tsImport('./State48WeeklyInsights.tsx', import.meta.url);
const State48WeeklyInsights = insightsModule.default.default ?? insightsModule.default;

const row = {
  generated_at: '2026-12-01T12:00:00Z', week_of: '2026-11-30',
  period_start: '2026-11-01', period_end: '2026-11-30', status: 'approved',
  wins: ['Synthetic win'], opportunities: ['Synthetic opportunity'], focus_next_week: ['Synthetic next action'],
};
const now = new Date('2026-12-03T12:00:00Z');
const labels = { going_up: 'Budget going up', holding: 'Budget holding', going_down: 'Budget going down' };
for (const [status, label] of Object.entries(labels)) {
  test(`renders planned ${status} after Next Week without private metadata`, () => {
    const readout = mapState48WeeklyReadout({ ...row, raw_agent_output: { budget_direction: {
      status, explanation: 'Latest owner instruction.', instructed_at: '2026-12-01T09:30:00Z',
      instruction_comment_id: 'private-synthetic-id',
    } } }, now);
    const html = renderToStaticMarkup(React.createElement(State48WeeklyInsights, { readout }));
    assert.ok(html.includes(label));
    assert.ok(html.indexOf('Budget Direction') > html.indexOf('Next Week'));
    assert.ok(html.includes('grid-cols-1') && html.includes('lg:grid-cols-4'));
    assert.ok(html.includes('Planned direction'));
    assert.ok(html.includes('not confirmation of an applied ad budget change'));
    assert.ok(html.includes('Latest owner instruction.'));
    assert.ok(html.includes('Dec 1, 2026'));
    assert.ok(html.includes('30-Day Performance Insights'));
    assert.ok(html.includes('Updated weekly.'));
    assert.match(html, /Reporting period: 2026-11-01 - 2026-11-30/);
    assert.equal(/clickup|instruction_comment_id|private-synthetic-id|raw_agent_output/i.test(html), false);
  });
}
test('renders neutral state for missing snapshots, absent or invalid metadata, never holding', () => {
  for (const readout of [null, mapState48WeeklyReadout(row, now), mapState48WeeklyReadout({ ...row, raw_agent_output: { budget_direction: { status: 'invalid' } } }, now)]) {
    const html = renderToStaticMarkup(React.createElement(State48WeeklyInsights, { readout }));
    assert.ok(html.includes('Awaiting budget direction'));
    assert.equal(html.includes('Budget holding'), false);
    assert.equal(html.includes('Owner instruction:'), false);
  }
});
test('null instruction dates do not render invalid dates', () => {
  const readout = mapState48WeeklyReadout({ ...row, raw_agent_output: { budget_direction: {
    status: 'holding', explanation: 'Continue the current plan.', instructed_at: null,
  } } }, now);
  const html = renderToStaticMarkup(React.createElement(State48WeeklyInsights, { readout }));
  assert.ok(html.includes('Budget holding'));
  assert.equal(html.includes('Invalid Date'), false);
  assert.equal(html.includes('Owner instruction:'), false);
});
