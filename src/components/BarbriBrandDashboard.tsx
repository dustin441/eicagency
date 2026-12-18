import React from 'react';
import { BRANDS, METRIC_LABELS, metricsForBrand, BRAND_PLATFORMS, PLATFORM_LABELS, type Metric, type Metrics } from '@/services/barbri-brand-core';
import type { BrandDashboard, ProviderReport } from '@/services/barbri-brand-report';

const COSTS = new Set<Metric>(['cpp', 'cpl', 'cpa', 'cost_checkout']);
const MONEY = new Set<Metric>(['spend', 'purchase_value', 'conversion_value', ...COSTS]);
function format(value: number | null | undefined, metric: Metric, currency: string | null) {
  if (value === null || value === undefined) return 'N/A';
  if (metric === 'roas') return `${value.toFixed(2)}×`;
  return new Intl.NumberFormat('en-US', MONEY.has(metric) && currency ? { style: 'currency', currency, maximumFractionDigits: 2 } : { maximumFractionDigits: 2 }).format(value);
}
function Comparison({ value, previous, metric, currency }: { value: number | null; previous: number | null; metric: Metric; currency: string | null }) {
  const change = value !== null && previous !== null && previous !== 0 ? (value - previous) / Math.abs(previous) * 100 : null;
  const better = change !== null && (COSTS.has(metric) ? change < 0 : change > 0);
  return <p className="mt-2 text-xs text-gray-500">Prior: {format(previous, metric, currency)}{change !== null && <span className={change === 0 ? 'ml-2 text-gray-500' : better ? 'ml-2 text-emerald-700' : 'ml-2 text-rose-600'}> {change > 0 ? '+' : ''}{change.toFixed(1)}%</span>}</p>;
}
function Breakdown({ title, rows, metrics, currency }: { title: string; rows: { name: string; current: Metrics; previous: Metrics }[]; metrics: Metric[]; currency: string | null }) {
  return <section className="overflow-hidden rounded-xl border border-gray-100 bg-white"><h3 className="border-b border-gray-100 px-5 py-4 text-sm font-bold text-gray-900">{title}</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="px-5 py-3">Name</th>{metrics.map(m => <th key={m} className="whitespace-nowrap px-5 py-3">{METRIC_LABELS[m]} / prior</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.name} className="border-t border-gray-100"><td className="max-w-sm px-5 py-3 text-gray-700">{row.name}</td>{metrics.map(m => <td key={m} className="whitespace-nowrap px-5 py-3 tabular-nums">{format(row.current[m], m, currency)}<span className="ml-2 text-xs text-gray-400">/ {format(row.previous[m], m, currency)}</span></td>)}</tr>)}</tbody></table>{rows.length === 0 && <p className="p-5 text-sm text-gray-500">No campaign data for these periods.</p>}</div></section>;
}
function Provider({ provider: p, data }: { provider: ProviderReport; data: BrandDashboard }) {
  const metrics = metricsForBrand(data.brand, p.platform);
  return <section className="space-y-4" aria-label={PLATFORM_LABELS[p.platform]}>
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-bold text-gray-900">{PLATFORM_LABELS[p.platform]}</h2><p className="mt-1 text-xs text-gray-500">{p.timezone ? `${p.currency} · ${p.timezone}` : 'Account timezone unavailable'}{p.updatedAt ? ` · Updated ${p.updatedAt}` : ''}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${p.status === 'available' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{p.status === 'available' ? 'Data available' : p.status === 'no_data' ? 'No data' : p.status === 'error' ? 'Source error' : 'Unavailable'}</span></div>
    <p className="text-sm text-gray-500">{p.message}</p>
    {p.platform === 'meta' && data.brand === 'cls' && <p className="text-xs text-gray-500"><strong>Tracked lead campaigns:</strong> Leads include only exact configured source events. CPL uses only tracked lead-campaign spend, excluding purchase/traffic spend. Missing lead mappings remain N/A; purchases include all campaigns.</p>}
    {p.platform === 'meta' && data.brand === 'adaptibar' && <p className="text-sm text-amber-800">Meta access is unavailable unless verified rows arrive. Checkouts and cost / checkout are the requested outcomes, not purchases.</p>}
    {(p.platform === 'reddit' || p.platform === 'linkedin') && p.status !== 'available' && <p className="text-xs text-gray-500">Provider access is under investigation. No zero-delivery claim is made.</p>}
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{metrics.map((m, i) => <div key={m} className={`rounded-xl border p-5 ${i > 0 ? 'border-emerald-100 bg-emerald-50/40' : 'border-gray-100 bg-white'}`}><p className="text-xs font-medium text-gray-500">{METRIC_LABELS[m]} {i > 0 && <span className="ml-1 text-[10px] font-bold uppercase text-emerald-700">North Star</span>}</p><p className="mt-2 text-2xl font-bold tabular-nums text-gray-900">{format(p.current?.[m], m, p.currency)}</p><Comparison value={p.current?.[m] ?? null} previous={p.previous?.[m] ?? null} metric={m} currency={p.currency} /></div>)}</div>
    {p.pacingWindow && <div className="rounded-xl border border-gray-100 bg-white p-5 text-sm text-gray-600"><strong className="text-gray-900">Calendar-month spend:</strong> {format(p.pacing?.spend, 'spend', p.currency)} <span className="text-xs text-gray-400">{p.pacingWindow.elapsed > 0 ? `(${p.pacingWindow.start} through ${p.pacingWindow.end}; common completed-day cutoff, current day excluded; independent of filters)` : '(No completed days this month; pacing unavailable)'}</span><p className="mt-2"><strong>Projected month spend:</strong> {format(p.pacingWindow.elapsed > 0 && p.pacing?.spend !== null && p.pacing?.spend !== undefined ? p.pacing.spend / p.pacingWindow.elapsed * p.pacingWindow.days : null, 'spend', p.currency)} <span className="text-xs text-gray-400">Completed-day run rate, not a budget target.</span></p></div>}
    {p.products.length > 0 && <><Breakdown title="CLS product performance" rows={p.products} metrics={metrics} currency={p.currency} /><p className="text-xs text-gray-500">Products use the explicit source product field. Unrecognized or unclassified offerings remain Other; campaign-name guesses are not used.</p></>}
    {p.current && <>
      <details className="rounded-xl border border-gray-100 bg-white p-5"><summary className="cursor-pointer text-sm font-bold text-gray-900">Daily spend trend</summary><div className="mt-4 space-y-2">{p.daily.length === 0 ? <p className="text-sm text-gray-500">No daily observations.</p> : p.daily.map(day => <div key={day.date} className="grid grid-cols-[6rem_1fr_6rem] items-center gap-3 text-xs"><span>{day.date}</span><div className="h-3 rounded bg-gray-100"><div className="h-3 rounded bg-brand-forest" style={{ width: `${Math.max(0, (day.spend ?? 0) / Math.max(1, ...p.daily.map(d => d.spend ?? 0)) * 100)}%` }} /></div><span className="text-right">{format(day.spend, 'spend', p.currency)}</span></div>)}</div></details>
      <Breakdown title="Campaign performance" rows={p.campaigns} metrics={metrics} currency={p.currency} />
    </>}
  </section>;
}
export default function BarbriBrandDashboard({ data }: { data: BrandDashboard }) {
  const brand = BRANDS.find(b => b.key === data.brand)!;
  const f = data.filters;
  const input = 'mt-1 block rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700';
  return <div className="min-h-screen bg-gray-50/50">
    <header className="border-b border-gray-100 bg-white px-6 py-5"><div className="mx-auto max-w-7xl space-y-4"><div><h1 className="text-xl font-bold text-gray-900">{brand.name}</h1><p className="mt-0.5 text-sm text-gray-400">Performance Dashboard · Provider-native outcomes</p></div>
      <form method="get" action={`/dashboard/${brand.id}`} className="flex flex-wrap items-end gap-3">
        {([['start', 'Start'], ['end', 'End'], ['comp_start', 'Comparison start'], ['comp_end', 'Comparison end']] as const).map(([key, label]) => <label key={key} className="text-xs font-medium text-gray-500">{label}<input className={input} type="date" name={key} defaultValue={f[key]} required /></label>)}
        <label className="text-xs font-medium text-gray-500">Platform<select name="channel" defaultValue={f.channel} className={input}><option value="all">All platforms</option>{BRAND_PLATFORMS[data.brand].map(p => <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>)}</select></label>
        <button className="rounded-lg bg-brand-forest px-4 py-2 text-sm font-semibold text-white" type="submit">Apply filters</button><a className="py-2 text-sm text-gray-500" href={`/dashboard/${brand.id}`}>Reset to MTD</a>
      </form><p className="text-xs text-gray-400">{f.start} – {f.end} vs {f.comp_start} – {f.comp_end}. Default: MTD vs previous calendar month. Dates use {data.filterTimezone ?? 'UTC for filter defaults only — account timezone is not yet verified'}. Each provider’s stored dates remain account-local.</p>
    </div></header>
    <main className="mx-auto max-w-7xl space-y-8 px-6 py-6">
      <section className="rounded-xl border border-gray-100 bg-white p-5"><h2 className="text-sm font-bold text-gray-900">Monthly budget pacing · all platforms</h2><div className="mt-3 grid gap-3 text-sm text-gray-600 sm:grid-cols-3"><p>Budget: <strong>{data.pacing.budgetError ? 'Budget unavailable' : data.pacing.budget === null ? 'No budget configured' : format(data.pacing.budget, 'spend', data.pacing.currency)} </strong></p><p>Month spend: <strong>{format(data.pacing.spend, 'spend', data.pacing.currency)}</strong></p><p>Projected: <strong>{format(data.pacing.projected, 'spend', data.pacing.currency)}</strong></p></div>{data.pacing.spend === null && <p className="mt-2 text-xs text-amber-800">Full source coverage and a common currency must be verified before blended pacing or projections are shown. See each platform’s calendar-month spend below.</p>}</section>
      {data.brand === 'pe' && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Strafford Webinars is unavailable and is not included as a verified source.</p>}
      {data.providers.map(provider => <Provider key={provider.platform} provider={provider} data={data} />)}
      <p className="border-t border-gray-200 pt-4 text-xs leading-relaxed text-gray-400">N/A means the metric is unavailable, has incomplete field coverage, or has no valid denominator. Zero is shown only for explicit source zeros. Purchase revenue and conversion value are different metrics; provider-attributed outcomes are not deduplicated across platforms.</p>
    </main>
  </div>;
}
