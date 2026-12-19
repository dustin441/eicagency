'use client';

import React, { useState } from 'react';
import KpiCards, { type KpiStat } from '@/components/KpiCards';
import { BarChart3 } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import FilterBar from '@/components/FilterBar';
import { BRANDS, METRIC_LABELS, metricsForBrand, PLATFORM_LABELS, type Metric, type Metrics } from '@/services/barbri-brand-core';
import type { BrandDashboard, ProviderReport } from '@/services/barbri-brand-report';
import BarbriBudgetEditor from './BarbriBudgetEditor';

const COSTS = new Set<Metric>(['cpp', 'cpl', 'cpa', 'cost_checkout']);
const MONEY = new Set<Metric>(['spend', 'purchase_value', 'conversion_value', ...COSTS]);
function format(value: number | null | undefined, metric: Metric, currency: string | null) {
  if (value === null || value === undefined) return 'N/A';
  if (metric === 'roas') return `${value.toFixed(2)}×`;
  return new Intl.NumberFormat('en-US', MONEY.has(metric) && currency ? { style: 'currency', currency, maximumFractionDigits: 2 } : { maximumFractionDigits: 2 }).format(value);
}

type ViewMetric = Metric | 'ctr';
type TableRow = { id?: string; name: string; current: Metrics; previous: Metrics; channel?: string; currency?: string | null; allowed?: Metric[] };
export function metricValue(summary: Metrics | null, metric: ViewMetric): number | null {
  if (!summary) return null;
  if (metric === 'ctr') return summary.impressions !== null && summary.impressions > 0 && summary.clicks !== null ? summary.clicks / summary.impressions * 100 : null;
  return summary[metric];
}
function display(value: number | null, metric: ViewMetric, currency: string | null) {
  return metric === 'ctr' ? value === null ? 'N/A' : `${value.toFixed(2)}%` : format(value, metric, currency);
}
function label(metric: ViewMetric) { return metric === 'ctr' ? 'CTR' : metric === 'impressions' ? 'Impr.' : METRIC_LABELS[metric]; }
type Sort = { key: ViewMetric; dir: 'asc' | 'desc' };
export function nextSort(sort: Sort, key: ViewMetric): Sort { return { key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' }; }
function rowValue(row: TableRow, summary: Metrics, metric: ViewMetric) { return row.allowed && !['impressions', 'clicks', 'ctr'].includes(metric) && !row.allowed.includes(metric as Metric) ? null : metricValue(summary, metric); }
export function sortRows(rows: TableRow[], key: ViewMetric, dir: 'asc' | 'desc') {
  return [...rows].sort((a, b) => {
    const av = rowValue(a, a.current, key), bv = rowValue(b, b.current, key);
    if (av === null) return bv === null ? 0 : 1;
    if (bv === null) return -1;
    return (av - bv) * (dir === 'desc' ? -1 : 1);
  });
}
function Breakdown({ title, rows, metrics, currency, channel = false, nameLabel }: { title: string; rows: TableRow[]; metrics: ViewMetric[]; currency: string | null; channel?: boolean; nameLabel?: string }) {
  const [sort, setSort] = useState<Sort>({ key: 'spend', dir: 'desc' });
  const get = rowValue;
  const sorted = sortRows(rows, sort.key, sort.dir);
  return <section className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
    <h3 className="border-b border-gray-100 px-6 py-4 text-sm font-semibold text-gray-700">{title}</h3>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-gray-50 text-left">
      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">{nameLabel ?? (channel ? 'Campaign' : 'Name')}</th>
      {channel && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Channel</th>}
      {metrics.map(m => <th key={m} aria-sort={sort.key === m ? sort.dir === 'desc' ? 'descending' : 'ascending' : 'none'} className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500"><button type="button" onClick={() => setSort(s => nextSort(s, m))} className={sort.key === m ? 'text-brand-forest' : 'hover:text-gray-800'}>{label(m)}{sort.key === m ? sort.dir === 'desc' ? ' ↓' : ' ↑' : ''}</button></th>)}
    </tr></thead><tbody className="divide-y divide-gray-50">{sorted.map(row => <tr key={`${row.channel ?? ''}:${row.id ?? row.name}`} className="transition-colors hover:bg-gray-50/50">
      <td className="max-w-[260px] truncate px-4 py-3 text-gray-700" title={row.name}>{row.name}</td>
      {channel && <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{row.channel}</td>}
      {metrics.map(m => { const curr = get(row, row.current, m), prev = get(row, row.previous, m); const change = curr !== null && prev !== null && prev !== 0 ? (curr - prev) / Math.abs(prev) * 100 : null; const favorable = change !== null && (COSTS.has(m as Metric) ? change < 0 : change > 0); return <td key={m} className="whitespace-nowrap px-4 py-3 text-right"><div className="font-mono text-xs text-gray-800">{display(curr, m, row.currency ?? currency)}</div>{change !== null && <span className={`inline-flex rounded-full px-1.5 py-0.5 text-xs font-semibold ${change === 0 ? 'bg-gray-100 text-gray-500' : favorable ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{change > 0 ? '+' : ''}{change.toFixed(1)}%</span>}</td>; })}
    </tr>)}</tbody></table>{rows.length === 0 && <p className="p-5 text-sm text-gray-500">No campaign data for these periods.</p>}</div>
  </section>;
}
function Provider({ provider: p, data }: { provider: ProviderReport; data: BrandDashboard }) {
  const metrics = metricsForBrand(data.brand, p.platform);
  if (!p.current || p.status !== 'available') return null;
  const delivery = ['impressions', 'clicks', 'ctr', ...metrics] as const;
  const stats: KpiStat[] = delivery.map(m => {
    const curr = metricValue(p.current, m), prev = metricValue(p.previous, m);
    const change = curr !== null && prev !== null && prev !== 0 ? (curr - prev) / Math.abs(prev) * 100 : null;
    const favorable = change !== null && (COSTS.has(m as Metric) ? change < 0 : change > 0);
    return { name: m === 'ctr' ? 'CTR' : METRIC_LABELS[m], value: m === 'ctr' ? curr === null ? 'N/A' : `${curr.toFixed(2)}%` : format(curr, m, p.currency), change: change === null ? '' : `${change > 0 ? '+' : ''}${change.toFixed(1)}%`, trend: change === null || change === 0 ? 'neutral' : favorable ? 'up' : 'down', color: 'text-brand-forest', icon: BarChart3, northStar: !['impressions', 'clicks', 'ctr', 'spend'].includes(m) };
  });
  return <section className="space-y-4" aria-label={PLATFORM_LABELS[p.platform]}>
    <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-400">{PLATFORM_LABELS[p.platform]} · {p.currency}</h2>
    {p.platform === 'meta' && data.brand === 'cls' && <p className="text-xs text-gray-500"><strong>Tracked lead campaigns:</strong> Leads include only exact configured source events. CPL uses only tracked lead-campaign spend, excluding purchase/traffic spend. Missing lead mappings remain N/A; purchases include all campaigns.</p>}
    {p.platform === 'meta' && data.brand === 'adaptibar' && <p className="text-sm text-amber-800">Meta access is unavailable unless verified rows arrive. Checkouts and cost / checkout are the requested outcomes, not purchases.</p>}

    <KpiCards stats={stats} variant="dashboard" />

  </section>;
}
export default function BarbriBrandDashboard({ data }: { data: BrandDashboard }) {
  const brand = BRANDS.find(b => b.key === data.brand)!;
  const f = data.filters;
  const pacing = data.pacing;
  const spentPct = pacing.budget !== null && pacing.budget > 0 && pacing.spend !== null ? pacing.spend / pacing.budget * 100 : null;
  const idealPct = pacing.window.elapsed / pacing.window.days * 100;
  const onPace = spentPct !== null && spentPct >= idealPct - 5;
  const chartProviders = data.providers.filter(p => p.current && p.status === 'available');
  const [chartChannel, setChartChannel] = useState<string>('');
  const provider = chartProviders.find(p => p.platform === chartChannel) ?? chartProviders[0];
  const chartMetrics: ViewMetric[] = provider ? [...metricsForBrand(data.brand, provider.platform).filter(m => m !== 'spend'), 'impressions', 'clicks', 'ctr'] : [];
  const [selectedMetric, setSelectedMetric] = useState<ViewMetric>(() => chartMetrics[0] ?? 'impressions');
  const activeMetric = chartMetrics.includes(selectedMetric) ? selectedMetric : chartMetrics[0];
  const campaignMetrics = (p: ProviderReport): Metric[] => [...new Set<Metric>([...metricsForBrand(data.brand, p.platform), ...(data.brand === 'barreview' ? ['cpp' as const] : data.brand === 'adaptibar' && p.platform !== 'meta' ? ['cpa' as const] : [])])];
  const timeSeries = provider?.daily.map(day => ({ date: day.date.slice(5), Spend: day.spend, Performance: metricValue(day.metrics, activeMetric) })) ?? [];
  return <div className="min-h-screen bg-gray-50/50">
    <header className="border-b border-gray-100 bg-white px-6 py-5"><div className="mx-auto max-w-7xl space-y-4"><div><h1 className="text-xl font-bold text-gray-900">{brand.name}</h1><p className="mt-0.5 text-sm text-gray-400">Performance Dashboard</p></div>
      <FilterBar effectiveFilters={f} channelOptions={[{ value: 'all', label: 'All Channels' }, ...(['google', 'meta', 'linkedin', 'reddit'] as const).map(value => ({ value, label: PLATFORM_LABELS[value] }))]} extraFilters={<div className="flex flex-wrap gap-x-3 gap-y-1 pb-2 text-xs text-gray-500">{data.providers.filter(p => p.status !== 'available').map(p => <span key={p.platform} title={p.message}>{PLATFORM_LABELS[p.platform]}: {p.status === 'no_data' ? 'No data' : 'Unavailable'}</span>)}{data.brand === 'pe' && <span>Strafford Webinars: Unavailable</span>}</div>} />
    </div></header>
    <main className="mx-auto max-w-7xl space-y-8 px-6 py-6">
      <section aria-label="Monthly budget pacing" className="rounded-xl border border-gray-100 bg-white p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold text-gray-700">Budget Pacing</h2>{spentPct !== null && <span className={`rounded-full px-2 py-1 text-xs font-semibold ${onPace ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{onPace ? 'On Track' : 'Behind Pace'}</span>}</div>
        <div className="mb-2 flex items-end justify-between gap-3"><div><span className="text-2xl font-bold text-gray-900">{format(pacing.spend, 'spend', pacing.currency)}</span><span className="ml-1 text-sm text-gray-400">spent</span></div><div className="flex items-center gap-1 text-sm text-gray-500">of <strong className="text-gray-700">{pacing.budgetError ? 'Budget unavailable' : pacing.budget === null ? 'No budget configured' : format(pacing.budget, 'spend', pacing.currency)}</strong><BarbriBudgetEditor brand={data.brand} current={pacing.budget} monthStart={pacing.window.start} /></div></div>
        {spentPct !== null && <><div role="progressbar" aria-label="Monthly budget spent" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, spentPct))} aria-valuetext={`${spentPct.toFixed(1)}% spent`} className="relative mb-1 h-3 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, spentPct))}%`, background: 'linear-gradient(90deg, #0B4A31, #1a7a52)' }} /><div title="Ideal pace" className="absolute top-0 bottom-0 w-0.5 bg-gray-400/60" style={{ left: `${Math.min(idealPct, 99)}%` }} /></div><div className="flex justify-between text-xs text-gray-400"><span>{`${spentPct.toFixed(1)}% spent`}</span><span>{`${idealPct.toFixed(1)}% ideal pace`}</span></div></>}
        <div className="mt-4 grid gap-4 text-sm text-gray-600 sm:grid-cols-3 lg:grid-cols-5">
          <p>Budget<br /><strong>{data.pacing.budgetError ? 'Budget unavailable' : data.pacing.budget === null ? 'No budget configured' : format(data.pacing.budget, 'spend', data.pacing.currency)}</strong></p>
          <p>Spend through yesterday<br /><strong>{format(data.pacing.spend, 'spend', data.pacing.currency)}</strong></p>
          <p>Required / day<br /><strong>{format(data.pacing.requiredDaily, 'spend', data.pacing.currency)}</strong></p>
          <p>Spend / day (last 7 days)<br /><strong>{format(data.pacing.dailySpend7, 'spend', data.pacing.currency)}</strong></p>
          <p>Projected month spend<br /><strong>{format(data.pacing.projected, 'spend', data.pacing.currency)}</strong></p>
        </div>
        <p className="mt-3 text-xs text-gray-500">{data.pacing.window.start} through {data.pacing.window.end}; current day excluded. Last 7 days: {data.pacing.last7Window.start} – {data.pacing.last7Window.end}. Projection = spend through yesterday + last-7-day daily spend × remaining days. Pacing is independent of the date/platform filters.</p>
        {data.pacing.includedPlatforms.length > 0 && <p className="mt-2 text-xs text-gray-500">Included: {data.pacing.includedPlatforms.join(', ')}.</p>}
        {data.pacing.excludedPlatforms.map(name => <p key={name} className="mt-1 text-xs font-medium text-amber-800">{name.replace(/ Ads$/, '')} not included</p>)}
        {data.pacing.spend === null && <p className="mt-2 text-xs text-amber-800">No complete source read in a common currency is available for pacing.</p>}
      </section>
      {data.providers.map(provider => <Provider key={provider.platform} provider={provider} data={data} />)}
      <section className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold text-gray-700">Spend &amp; Performance</h3><div className="flex flex-wrap items-center justify-end gap-2">
          {chartProviders.length > 0 && <select aria-label="Chart channel" className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-500" value={provider.platform} onChange={event => setChartChannel(event.target.value)}>{chartProviders.map(p => <option key={p.platform} value={p.platform}>{PLATFORM_LABELS[p.platform]} · {p.currency}</option>)}</select>}
          <div role="group" aria-label="Chart metric" className="flex flex-wrap gap-1">{chartMetrics.map(m => <button key={m} type="button" aria-pressed={activeMetric === m} onClick={() => setSelectedMetric(m)} className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${activeMetric === m ? 'border-brand-forest bg-brand-forest/5 text-brand-forest' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>{label(m)}</button>)}</div>
        </div></div>
        {timeSeries.length === 0 ? <p className="text-sm text-gray-400">No daily observations for the selected period.</p> : <ResponsiveContainer width="100%" height={240}><AreaChart data={timeSeries} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
          <defs><linearGradient id="barbriSpendGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#EB541E" stopOpacity={0.15} /><stop offset="95%" stopColor="#EB541E" stopOpacity={0} /></linearGradient><linearGradient id="barbriMetricGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0B4A31" stopOpacity={0.12} /><stop offset="95%" stopColor="#0B4A31" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" /><XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis yAxisId="spend" orientation="left" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} tickFormatter={v => format(Number(v), 'spend', provider.currency)} /><YAxis yAxisId="metric" orientation="right" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} tickFormatter={v => display(Number(v), activeMetric, provider.currency)} />
          <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }} formatter={(value, name) => [display(value == null ? null : Number(value), name === 'Spend' ? 'spend' : activeMetric, provider.currency), name === 'Spend' ? 'Spend' : label(activeMetric)]} /><Legend wrapperStyle={{ fontSize: 12 }} />
          <Area yAxisId="spend" type="monotone" dataKey="Spend" stroke="#EB541E" strokeWidth={2} fill="url(#barbriSpendGrad)" dot={false} connectNulls={false} /><Area yAxisId="metric" type="monotone" dataKey="Performance" name={label(activeMetric)} stroke="#0B4A31" strokeWidth={2} fill="url(#barbriMetricGrad)" dot={false} connectNulls={false} />
        </AreaChart></ResponsiveContainer>}
        {provider && <p className="mt-2 text-xs text-gray-400">{PLATFORM_LABELS[provider.platform]} · {provider.currency}. Each channel is shown independently; unlike outcomes and currencies are not added.</p>}
      </section>
      <Breakdown title="Campaign Performance" channel currency={null} metrics={[...new Set<ViewMetric>(['impressions', 'clicks', 'ctr', 'spend', ...data.providers.filter(p => p.current).flatMap(campaignMetrics)])]} rows={data.providers.flatMap(p => p.campaigns.map(row => ({ ...row, channel: PLATFORM_LABELS[p.platform], currency: p.currency, allowed: campaignMetrics(p) })))} />
      {data.brand === 'cls' && <Breakdown title="CLS product performance" nameLabel="Product" channel currency={null} metrics={['spend', 'leads', 'cpl', 'purchases']} rows={data.providers.flatMap(p => p.products.map(product => ({ ...product, channel: PLATFORM_LABELS[p.platform], currency: p.currency, allowed: metricsForBrand(data.brand, p.platform) })))} />}
      {data.brand === 'barreview' && data.outside.length > 0 && <section aria-label="Outside Bar Review pacing" className="space-y-4 rounded-xl border border-gray-100 bg-white p-6 shadow-sm"><h2 className="text-lg font-bold text-gray-900">Outside Bar Review pacing</h2><p className="text-sm text-gray-600">FT_Leads and the LinkedIn B2B campaigns have separate budgets. Their spend and leads are shown here for the selected dates and are excluded from Bar Review North Stars, pacing and projections.</p>{data.outside.map(group => <div key={group.platform} className="space-y-3"><h3 className="font-semibold text-gray-900">{PLATFORM_LABELS[group.platform]}</h3><p className="text-sm text-gray-600">Spend: <strong>{format(group.current?.spend, 'spend', group.currency)}</strong> · Leads: <strong>{format(group.current?.leads, 'leads', group.currency)}</strong></p><Breakdown title={`${PLATFORM_LABELS[group.platform]} · separate budget`} rows={group.campaigns} metrics={['spend', 'leads']} currency={group.currency} /></div>)}</section>}
      <p className="border-t border-gray-200 pt-4 text-xs leading-relaxed text-gray-400">N/A means the metric is unavailable, has incomplete field coverage, or has no valid denominator. Zero is shown only for explicit source zeros. Purchase revenue and conversion value are different metrics; provider-attributed outcomes are not deduplicated across platforms.</p>
    </main>
  </div>;
}
