import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { saveBarbriMonthlyBudget } from '../../lib/barbri-brand-budget.ts';

for (const access of ['unauthorized', 'forbidden'] as const) {
  test(`server action enforces real domain authorization (${access}) before creating EIC database client`, async () => {
    const calls: string[] = [];
    const module = { exports: {} };
    const code = transformSync(readFileSync(new URL('./barbri-brands-actions.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'cjs' }).code;
    vm.runInNewContext(code, { module, exports: module.exports, require(id: string) {
      if (id === 'next/cache') return { revalidatePath: () => calls.push('revalidated') };
      if (id === '@/lib/auth-guard') return { checkBudgetEditor: async (client: string) => { calls.push(client); return access; } };
      if (id === '@/lib/barbri-brand-budget') return { saveBarbriMonthlyBudget };
      if (id === '@/lib/spartaco-supabase-server') return { createEicSupabaseClient: () => { calls.push('DB'); throw Error('Must not access database'); } };
      throw Error(`Unexpected import ${id}`);
    } });
    const action = module.exports as { updateBarbriMonthlyBudget: (brand: string, month: string, value: string) => Promise<{ error?: string }> };
    const result = await action.updateBarbriMonthlyBudget('pe', '2026-12-01', '100');
    assert.equal(result.error, 'Not authorized to edit this budget');
    assert.deepEqual(calls, ['barbri-pe']);
  });
}
