'use server';

import { revalidatePath } from 'next/cache';
import { checkBudgetEditor } from '@/lib/auth-guard';
import { saveBarbriMonthlyBudget } from '@/lib/barbri-brand-budget';
import { createEicSupabaseClient } from '@/lib/spartaco-supabase-server';
import type { Brand } from '@/services/barbri-brand-core';

export async function updateBarbriMonthlyBudget(brand: Brand, monthStart: string, value: string): Promise<{ error?: string }> {
  const result = await saveBarbriMonthlyBudget(brand, monthStart, value, {
    authorize: checkBudgetEditor,
    createDb: createEicSupabaseClient,
  });
  if (!result.error) revalidatePath(`/dashboard/barbri-${brand}`);
  return result;
}
