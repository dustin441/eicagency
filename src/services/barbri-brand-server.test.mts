import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { createBarbriRepository } from './barbri-brand-analytics';

test('real Supabase adapter scopes provider tables, inclusive dates, stable pages and client budget', async () => {
  const urls: URL[] = [];
  const db = createClient('https://barbri-test.invalid', 'synthetic-test-key', { global: { fetch: async input => {
    const url = new URL(String(input)); urls.push(url);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const rows = url.pathname.endsWith('/budgets') ? [{ budget: 12500 }] : Array.from({ length: offset === 0 ? 1000 : 1 }, (_, i) => ({ campaign_id: String(offset + i) }));
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } } });
  const repo = createBarbriRepository('pe', db);
  const rows = await repo.rows('google', '2026-02-01', '2026-02-28');
  assert.equal(rows.length, 1001);
  assert.equal(urls[0].pathname, '/rest/v1/barbri_pe_google');
  assert.deepEqual(urls[0].searchParams.getAll('date'), ['gte.2026-02-01', 'lte.2026-02-28']);
  assert.equal(urls[0].searchParams.get('order'), 'date.asc,account_id.asc,campaign_id.asc,product.asc');
  assert.equal(urls[1].searchParams.get('offset'), '1000');
  assert.equal(await repo.budget('barbri-pe', '2026-03-01'), 12500);
  assert.equal(urls[2].searchParams.get('client'), 'eq.barbri-pe');
  assert.equal(urls[2].searchParams.get('period_start'), 'eq.2026-03-01');
});

test('real Supabase adapter never returns page-one totals after a page-two failure', async () => {
  const db = createClient('https://barbri-test.invalid', 'synthetic-test-key', { global: { fetch: async input => {
    const offset = Number(new URL(String(input)).searchParams.get('offset') ?? 0);
    return new Response(JSON.stringify(offset === 0 ? Array.from({ length: 1000 }, () => ({ spend: 1 })) : { message: 'private DB failure' }), { status: offset === 0 ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
  } } });
  await assert.rejects(createBarbriRepository('cls', db).rows('meta', '2026-02-01', '2026-02-28'), /^Error: Unable to load complete provider data$/);
});
