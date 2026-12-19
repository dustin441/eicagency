import type { SupabaseClient } from '@supabase/supabase-js';
import { BRANDS, calendarWindow } from '../services/barbri-brand-core.ts';
import { validateEditableBudget } from './budget-update.ts';

/** Never strip currency signs, separators, or other invalid characters. */
export function parseBarbriBudget(value: unknown): { budget: number | null; error?: never } | { error: string; budget?: never } {
  if (typeof value !== 'string') return { error: 'Invalid budget amount' };
  const text = value.trim();
  if (!text) return { budget: null };
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return { error: 'Invalid budget amount' };
  const budget = Number(text);
  const error = validateEditableBudget(budget);
  return error ? { error } : { budget };
}

type Dependencies = {
  authorize: (client: string) => Promise<'ok' | 'unauthorized' | 'forbidden'>;
  createDb: () => SupabaseClient;
  now?: () => Date;
};
const SAVE_ERROR = 'Unable to save monthly budget. Please try again.';

/** Auth precedes all database access. Calendar authority is server-side Google metadata. */
export async function saveBarbriMonthlyBudget(
  brand: unknown, monthStart: unknown, value: unknown, deps: Dependencies,
): Promise<{ error?: string }> {
  const entry = BRANDS.find(b => b.key === brand);
  if (!entry) return { error: 'Invalid brand' };
  try {
    if (await deps.authorize(entry.id) !== 'ok') return { error: 'Not authorized to edit this budget' };
    const parsed = parseBarbriBudget(value);
    if (parsed.error) return { error: parsed.error };
    const db = deps.createDb();
    const { data: metadata, error: metadataError } = await db.from(`barbri_${entry.key}_google`)
      .select('timezone').order('date', { ascending: false }).order('account_id').order('campaign_id').order('product').limit(1);
    if (metadataError) return { error: SAVE_ERROR };
    const timezone = metadata?.[0]?.timezone || 'America/Chicago';
    const month = calendarWindow((deps.now ?? (() => new Date()))(), timezone);
    if (monthStart !== month.start) return { error: 'The current month has changed. Refresh before editing the budget.' };
    const periodEnd = `${month.start.slice(0, 7)}-${String(month.days).padStart(2, '0')}`;
    if (parsed.budget === null) {
      // Delete the explicit record only: never touch another brand or a covering/stale month.
      const { error } = await db.from('budgets').delete().eq('client', entry.id).eq('period_start', month.start);
      if (error) return { error: SAVE_ERROR };
    } else {
      const { error } = await db.from('budgets').upsert({ client: entry.id, budget: parsed.budget, period_start: month.start, period_end: periodEnd }, { onConflict: 'client,period_start' });
      // Without the approved unique key, an insert/update fallback can race and corrupt pacing.
      if (error?.code === '42P10') return { error: 'Monthly budget storage is not configured for safe updates. Contact your administrator.' };
      if (error) return { error: SAVE_ERROR };
    }
    const { data, error } = await db.from('budgets').select('client,budget,period_start,period_end')
      .eq('client', entry.id).eq('period_start', month.start);
    if (error || !data) return { error: SAVE_ERROR };
    const verified = parsed.budget === null ? data.length === 0 : data.length === 1
      && data[0].client === entry.id && data[0].period_start === month.start && data[0].period_end === periodEnd
      && data[0].budget !== null && Number(data[0].budget) === parsed.budget;
    return verified ? {} : { error: 'Monthly budget save could not be verified. Refresh before trying again.' };
  } catch {
    // Never expose auth, connection, service-role, or database error details.
    return { error: SAVE_ERROR };
  }
}
