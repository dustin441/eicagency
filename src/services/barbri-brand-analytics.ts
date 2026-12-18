import 'server-only';
import { createEicSupabaseClient } from '@/lib/spartaco-supabase-server';
import { fetchAllPages, type Brand, type ProviderRow, type Search } from './barbri-brand-core';
import { buildBrandDashboard, type Repository } from './barbri-brand-report';

/** Dedicated provider tables intentionally bypass MMP for these six brands. */
export function createBarbriRepository(brand: Brand, db = createEicSupabaseClient()): Repository {
  const table = (platform: string) => `barbri_${brand}_${platform}`;
  return {
    async metadata(platform) {
      const { data, error } = await db.from(table(platform)).select('*')
        .order('date', { ascending: false }).order('account_id').order('campaign_id').order('product').limit(1);
      if (error) throw new Error('Unable to read source status');
      return (data?.[0] ?? null) as unknown as ProviderRow | null;
    },
    async rows(platform, start, end) {
      return fetchAllPages<ProviderRow>(async (from, to) => {
        const { data, error } = await db.from(table(platform))
          .select('date,campaign_id,campaign_name,account_id,currency,timezone,spend,impressions,clicks,purchases,purchase_value,leads,checkouts,conversion_value,conversions,product,updated_at')
          .gte('date', start).lte('date', end)
          // Unique warehouse grain: date + account_id + campaign_id + product.
          .order('date').order('account_id').order('campaign_id').order('product').range(from, to);
        return { data: data as unknown as ProviderRow[] | null, error };
      });
    },
    async budget(clientId, monthStart) {
      // Use only a budget covering the current month, never a stale latest row.
      const { data, error } = await db.from('budgets').select('budget').eq('client', clientId)
        .lte('period_start', monthStart).gte('period_end', monthStart)
        .order('period_start', { ascending: false }).limit(1);
      if (error) throw new Error('Unable to load budget');
      const value = data?.[0]?.budget;
      if (value === null || value === undefined) return null;
      const budget = Number(value);
      return Number.isFinite(budget) && budget >= 0 ? budget : null;
    },
  };
}
export async function fetchBarbriBrandDashboard(brand: Brand, search: Search) {
  return buildBrandDashboard(brand, search, createBarbriRepository(brand));
}
