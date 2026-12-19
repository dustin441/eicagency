import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEffectiveFilterDates } from './filterbar-effective-dates.ts';
const effective = { start: '2026-12-01', end: '2026-12-17', comp_start: '2026-11-01', comp_end: '2026-11-17', channel: 'all' };
test('server-effective dates preserve approved MTD comparison instead of inventing a rolling range', () => {
 assert.deepEqual(resolveEffectiveFilterDates(new URLSearchParams(), effective, {start:'2026-11-19',end:'2026-12-18'}), effective);
});
test('explicit URL values win while non-opted-in clients retain existing rolling defaults', () => {
 assert.equal(resolveEffectiveFilterDates(new URLSearchParams('start=2025-01-01&channel=google'),effective,{start:'x',end:'y'}).start,'2025-01-01');
 assert.deepEqual(resolveEffectiveFilterDates(new URLSearchParams(),undefined,{start:'x',end:'y'}),{start:'x',end:'y',comp_start:'',comp_end:'',channel:'all'});
});
