import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseBarbriBudget, saveBarbriMonthlyBudget } from './barbri-brand-budget.ts';

test('blank means clear; decimal input is strict and uses existing positive finite limit', () => {
  assert.deepEqual(parseBarbriBudget('  '), { budget: null });
  assert.deepEqual(parseBarbriBudget('1234.56'), { budget: 1234.56 });
  assert.deepEqual(parseBarbriBudget('100000000'), { budget: 100000000 });
  for (const value of ['0', '-1', 'Infinity', 'NaN', '$500', '1,000', '12abc', '1e3', '0x10', '100000001']) assert.ok(parseBarbriBudget(value).error, value);
});

type Row = { client: string; period_start: string; period_end: string; budget: number | null };
function fixture(options: { access?: 'ok' | 'unauthorized' | 'forbidden'; timezone?: string | null; now?: string; error?: boolean; badReadback?: boolean; missingConflict?: boolean } = {}) {
  const rows: Row[] = [{ client: 'barbri-pe', period_start: '2026-11-01', period_end: '2026-11-30', budget: 10 }];
  const calls: unknown[][] = [];
  const db = { from(table: string) {
    calls.push(['from', table]);
    const filters: Record<string, unknown> = {};
    let operation = 'read';
    const q = {
      select(fields: string) { calls.push(['select', fields]); return q; },
      order() { return q; }, limit(n: number) { calls.push(['limit', n]); return q; },
      eq(key: string, value: unknown) { filters[key] = value; calls.push(['eq', key, value]); return q; },
      upsert(row: Row, config: unknown) { calls.push(['upsert', row, config]); operation = 'upsert'; if (!options.error && !options.missingConflict) { const i = rows.findIndex(r => r.client === row.client && r.period_start === row.period_start); if (i < 0) rows.push(row); else rows[i] = row; } return q; },
      delete() { calls.push(['delete']); operation = 'delete'; return q; },
      then(resolve: (v: unknown) => unknown) {
        if (operation === 'upsert' && options.missingConflict) return Promise.resolve(resolve({ data: null, error: { code: '42P10', message: 'sensitive schema internals' } }));
        if (options.error) return Promise.resolve(resolve({ data: null, error: { message: 'secret connection details' } }));
        if (table !== 'budgets') return Promise.resolve(resolve({ data: options.timezone === null ? [] : [{ timezone: options.timezone ?? 'America/Chicago' }], error: null }));
        const matches = rows.filter(r => Object.entries(filters).every(([k, v]) => r[k as keyof Row] === v));
        if (operation === 'delete') for (const row of matches) rows.splice(rows.indexOf(row), 1);
        return Promise.resolve(resolve({ data: options.badReadback ? [] : (operation === 'delete' ? [] : matches), error: null }));
      },
    }; return q;
  } } as unknown as SupabaseClient;
  const deps = {
    authorize: async (client: string) => { calls.push(['authorize', client]); return options.access ?? 'ok' as const; },
    createDb: () => { calls.push(['createDb']); return db; },
    now: () => new Date(options.now ?? '2026-12-18T12:00:00Z'),
  };
  return { rows, calls, deps };
}

test('authenticated save inserts exact brand/current month and verifies independent readback', async () => {
  const f = fixture();
  assert.deepEqual(await saveBarbriMonthlyBudget('pe', '2026-12-01', '2500', f.deps), {});
  assert.deepEqual(f.calls[0], ['authorize', 'barbri-pe']);
  assert.deepEqual(f.rows[1], { client: 'barbri-pe', period_start: '2026-12-01', period_end: '2026-12-31', budget: 2500 });
  assert.ok(f.calls.some(c => c[0] === 'upsert' && JSON.stringify(c[2]) === JSON.stringify({ onConflict: 'client,period_start' })));
  assert.equal(f.calls.filter(c => c[0] === 'from' && c[1] === 'budgets').length, 2);
  assert.ok(f.calls.some(c => c[0] === 'limit' && c[1] === 1));
});

test('missing uniqueness fails closed without a race-prone insert fallback', async () => {
  const f = fixture({ missingConflict: true });
  const result = await saveBarbriMonthlyBudget('pe', '2026-12-01', '100', f.deps);
  assert.equal(result.error, 'Monthly budget storage is not configured for safe updates. Contact your administrator.');
  assert.equal(f.rows.length, 1);
  assert.doesNotMatch(result.error!, /sensitive|42P10/);
});

test('runtime brand validation and both auth denials prevent any database access', async () => {
  for (const access of ['unauthorized', 'forbidden'] as const) {
    const f = fixture({ access });
    assert.deepEqual(await saveBarbriMonthlyBudget('pe', '2026-12-01', '500', f.deps), { error: 'Not authorized to edit this budget' });
    assert.equal(f.calls.length, 1);
  }
  const f = fixture();
  for (const brand of ['bad', '__proto__', 'pe_google;drop', null, {}]) assert.ok((await saveBarbriMonthlyBudget(brand, '2026-12-01', '500', f.deps)).error);
  assert.deepEqual(f.calls, []);
});

test('clear removes only exact brand and month, leaves old and other-brand rows, and is idempotent', async () => {
  const f = fixture();
  f.rows.push({ client: 'barbri-pe', period_start: '2026-12-01', period_end: '2026-12-31', budget: 500 }, { client: 'barbri-cls', period_start: '2026-12-01', period_end: '2026-12-31', budget: 700 });
  assert.deepEqual(await saveBarbriMonthlyBudget('pe', '2026-12-01', '', f.deps), {});
  assert.deepEqual(f.rows.map(r => [r.client, r.period_start]), [['barbri-pe', '2026-11-01'], ['barbri-cls', '2026-12-01']]);
  assert.deepEqual(await saveBarbriMonthlyBudget('pe', '2026-12-01', '  ', f.deps), {});
});

test('repeat save updates same row and leap-month end is calendar-correct', async () => {
  const f = fixture({ now: '2028-02-20T12:00:00Z' });
  await saveBarbriMonthlyBudget('pe', '2028-02-01', '100', f.deps);
  assert.deepEqual(await saveBarbriMonthlyBudget('pe', '2028-02-01', '200', f.deps), {});
  assert.equal(f.rows.length, 2);
  assert.equal(f.rows[1].budget, 200);
  assert.equal(f.rows[1].period_end, '2028-02-29');
});

test('server metadata timezone controls month crossover, not UTC or client value', async () => {
  for (const timezone of ['America/Chicago', 'America/New_York', 'EST', null]) {
    const f = fixture({ timezone, now: '2027-01-01T04:30:00Z' });
    assert.ok((await saveBarbriMonthlyBudget('pe', '2027-01-01', '100', f.deps)).error);
    assert.equal(f.calls.filter(c => c[0] === 'upsert' || c[0] === 'delete').length, 0);
    assert.deepEqual(await saveBarbriMonthlyBudget('pe', '2026-12-01', '100', f.deps), {});
  }
});

test('stale, non-start, future and malformed months cannot write or clear', async () => {
  for (const month of ['2026-11-01', '2026-12-02', '2027-01-01', 'garbage', null]) {
    const f = fixture();
    assert.ok((await saveBarbriMonthlyBudget('pe', month, '', f.deps)).error);
    assert.equal(f.calls.filter(c => c[0] === 'delete' || c[0] === 'upsert').length, 0);
  }
});

test('invalid budgets fail before database access and errors never leak internals', async () => {
  const f = fixture();
  assert.ok((await saveBarbriMonthlyBudget('pe', '2026-12-01', '$500', f.deps)).error);
  assert.equal(f.calls.length, 1);
  for (const options of [{ error: true }, { badReadback: true }, { timezone: 'not-a-timezone' }]) {
    const broken = fixture(options);
    const result = await saveBarbriMonthlyBudget('pe', '2026-12-01', '500', broken.deps);
    assert.ok(result.error);
    assert.doesNotMatch(result.error!, /secret|connection details|not-a-timezone/);
  }
});
