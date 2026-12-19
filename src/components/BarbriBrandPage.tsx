import React from 'react';
import BarbriBrandDashboard from './BarbriBrandDashboard';
import { fetchBarbriBrandDashboard } from '@/services/barbri-brand-analytics';
import { BRANDS, type Brand, type Search } from '@/services/barbri-brand-core';

/** The owning route must authorize its independent client ID before rendering. */
export default async function BarbriBrandPage({ brand, search }: { brand: Brand; search: Search }) {
  let data;
  try { data = await fetchBarbriBrandDashboard(brand, search); }
  catch {
    const client = BRANDS.find(b => b.key === brand)!;
    return <main className="mx-auto max-w-7xl space-y-4 p-6"><h1 className="text-xl font-bold text-gray-900">{client.name}</h1><div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Unable to load this dashboard. Check the date/platform filters or try again later. No partial totals are shown.</div><a className="text-sm font-semibold text-brand-forest" href={`/dashboard/${client.id}`}>Reset filters</a></main>;
  }
  return <BarbriBrandDashboard data={data} />;
}
