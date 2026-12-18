import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BRANDS } from '../services/barbri-brand-core.ts';

test('six independent clients are wired into sidebar detection, login and fallback access', async () => {
  for (const file of ['../app/dashboard/layout.tsx', '../app/login/page.tsx', './auth-guard.ts']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /BRANDS/);
  }
  const layout = await readFile(new URL('../app/dashboard/layout.tsx', import.meta.url), 'utf8');
  assert.ok(layout.indexOf('const barbriBrand =') < layout.indexOf("if (pathname.startsWith('/dashboard/barbri'))"));
  for (const brand of BRANDS) {
    const page = await readFile(new URL(`../app/dashboard/${brand.id}/page.tsx`, import.meta.url), 'utf8');
    assert.ok(page.indexOf(`await requireClientAccess('${brand.id}')`) < page.indexOf('return <BarbriBrandPage'));
    assert.match(page, new RegExp(`brand="${brand.key}"`));
  }
});
