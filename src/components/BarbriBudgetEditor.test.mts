import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
function loadEditor() {
  const filename = new URL('./BarbriBudgetEditor.tsx', import.meta.url);
  const code = transformSync(readFileSync(filename, 'utf8'), { loader: 'tsx', format: 'cjs', jsx: 'automatic' }).code;
  const module = { exports: {} };
  vm.runInNewContext(code, { exports: module.exports, module, require: (id: string) => {
    if (id === '@/lib/budget-update') return { MAX_EDITABLE_BUDGET: 100_000_000 };
    if (id === 'next/navigation') return { useRouter: () => ({ refresh() {} }) };
    if (id.includes('barbri-brands-actions')) return { updateBarbriMonthlyBudget: async () => ({}) };
    return require(id);
  } });
  return module.exports as { default: React.ComponentType<{ brand: 'pe'; current: number | null; monthStart: string }> };
}

test('pencil is rendered even without any configured budget and no default value is invented', () => {
  const Editor = loadEditor().default;
  const html = renderToStaticMarkup(React.createElement(Editor, { brand: 'pe', current: null, monthStart: '2026-12-01' }));
  assert.match(html, /aria-label="Edit monthly budget"/);
  assert.doesNotMatch(html, /\$|value="[1-9]/);
});
