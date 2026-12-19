'use client';

import React, { useState } from 'react';
import KpiCards, { type KpiStat } from '@/components/KpiCards';
import { BarChart3 } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import FilterBar from '@/components/FilterBar';
import { BRANDS, BRAND_PLATFORMS, METRIC_LABELS, metricsForBrand, PLATFORM_LABELS, type Metric, type Metrics } from '@/services/barbri-brand-core';
import type { BrandDashboard, ProviderReport } from '@/services/barbri-brand-report';
import BarbriBudgetEditor from './BarbriBudgetEditor';

const COSTS = new Set<Metric>(['cpp', 'cpl', 'cpa', 'cost_checkout']);
const MONEY = new Set<Metric>(['spend', 'purchase_value', 'conversion_value', ...COSTS]);
function format(value: number | null | undefined, metric: Metric, currency: string | null) {
  if (value === null || value === undefined) return 'N/A';
  if (metric === 'roas') return `${value.toFixed(2)}×`;
  // Same money style as CBA/Kinsey: whole dollars, cents only for small values.
  const digits = Math.abs(value) >= 100 ? 0 : 2;
  return new Intl.NumberFormat('en-US', MONEY.has(metric) && currency ? { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits } : { maximumFractionDigits: ['leads', 'purchases', 'checkouts', 'conversions', 'impressions', 'clicks'].includes(metric) ? 0 : 2 }).format(value);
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
      <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">{nameLabel ?? (channel ? 'Campaign' : 'Name')}</th>
      {channel && <th className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Channel</th>}
      {metrics.map(m => <th key={m} aria-sort={sort.key === m ? sort.dir === 'desc' ? 'descending' : 'ascending' : 'none'} className="whitespace-nowrap px-3 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500"><button type="button" onClick={() => setSort(s => nextSort(s, m))} className={sort.key === m ? 'text-brand-forest' : 'hover:text-gray-800'}>{label(m)}{sort.key === m ? sort.dir === 'desc' ? ' ↓' : ' ↑' : ''}</button></th>)}
    </tr></thead><tbody className="divide-y divide-gray-50">{sorted.map(row => <tr key={`${row.channel ?? ''}:${row.id ?? row.name}`} className="transition-colors hover:bg-gray-50/50">
      <td className="min-w-[200px] max-w-[320px] break-words px-3 py-3 text-gray-700">{row.name}</td>
      {channel && <td className="whitespace-nowrap px-3 py-3 text-xs text-gray-500">{row.channel?.replace(/ Ads$/, '')}</td>}
      {metrics.map(m => { const curr = get(row, row.current, m), prev = get(row, row.previous, m); const change = curr !== null && prev !== null && prev !== 0 ? (curr - prev) / Math.abs(prev) * 100 : null; const favorable = change !== null && (COSTS.has(m as Metric) ? change < 0 : change > 0); return <td key={m} className="whitespace-nowrap px-3 py-3 text-right"><div className="font-mono text-xs text-gray-800">{display(curr, m, row.currency ?? currency)}</div>{change !== null && <span className={`inline-flex rounded-full px-1.5 py-0.5 text-xs font-semibold ${change === 0 ? 'bg-gray-100 text-gray-500' : favorable ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{change > 0 ? '+' : ''}{change.toFixed(1)}%</span>}</td>; })}
    </tr>)}</tbody></table>{rows.length === 0 && <p className="p-5 text-sm text-gray-500">No campaign data for these periods.</p>}</div>
  </section>;
}
type Part = { metrics: Metrics | null; allowed: readonly Metric[] };
const VOLUME = ['purchases', 'purchase_value', 'leads', 'checkouts', 'conversion_value', 'conversions'] as const;
const WEIGHTED: [Metric, Metric][] = [['cpp', 'purchases'], ['cpl', 'leads'], ['cpa', 'conversions'], ['cost_checkout', 'checkouts']];
// Brand total across the channels in view. An outcome is summed only over the channels
// that report it (e.g. LinkedIn has no purchase revenue), so a missing source never reads as zero.
export function combineMetrics(parts: Part[]): Metrics {
  const sum = (m: Metric, ps: Part[]) => {
    if (ps.length === 0) return null;
    const values = ps.map(p => p.metrics?.[m] ?? null);
    return values.every(v => v !== null) ? (values as number[]).reduce((a, b) => a + b, 0) : null;
  };
  const out = { spend: sum('spend', parts), impressions: sum('impressions', parts), clicks: sum('clicks', parts) } as Metrics;
  for (const m of VOLUME) out[m] = sum(m, parts.filter(p => p.allowed.includes(m)));
  // Cost ratios are re-weighted by their own denominator so CLS Meta keeps its tracked-lead CPL.
  for (const [cost, den] of WEIGHTED) {
    const ps = parts.filter(p => p.allowed.includes(cost));
    let num = 0, total = 0, broken = ps.length === 0;
    for (const p of ps) {
      const c = p.metrics?.[cost] ?? null, n = p.metrics?.[den] ?? null;
      if (n === null) { broken = true; break; }
      if (n > 0) { if (c === null) { broken = true; break; } num += c * n; total += n; }
    }
    out[cost] = broken || total === 0 ? null : num / total;
  }
  const roasParts = parts.filter(p => p.allowed.includes('roas'));
  const value = sum('purchase_value', roasParts), spend = sum('spend', roasParts);
  out.roas = value !== null && spend !== null && spend > 0 ? value / spend : null;
  return out;
}
function brandMetrics(data: BrandDashboard, providers: ProviderReport[]): Metric[] {
  const order: Metric[] = [];
  for (const p of providers) for (const m of metricsForBrand(data.brand, p.platform)) if (!order.includes(m)) order.push(m);
  return order;
}
function money(value: number | null, currency: string | null) { return format(value, 'spend', currency); }
export default function BarbriBrandDashboard({ data }: { data: BrandDashboard }) {
  const brand = BRANDS.find(b => b.key === data.brand)!;
  const f = data.filters;
  const pacing = data.pacing;
  const spentPct = pacing.budget !== null && pacing.budget > 0 && pacing.spend !== null ? pacing.spend / pacing.budget * 100 : null;
  const idealPct = pacing.window.elapsed / pacing.window.days * 100;
  const onPace = spentPct !== null && spentPct >= idealPct - 5;
  const available = data.providers.filter(p => p.current && p.status === 'available');
  const currency = available[0]?.currency ?? pacing.currency ?? 'USD';
  // A channel counts toward an outcome only if it actually reports it (LinkedIn has no purchase revenue).
  const allowedFor = (p: ProviderReport): Metric[] => metricsForBrand(data.brand, p.platform).filter(m => m === 'spend' || (p.current?.[m] ?? null) !== null);
  const parts = (pick: (p: ProviderReport) => Metrics | null) => available.map(p => ({ metrics: pick(p), allowed: allowedFor(p) }));
  const current = combineMetrics(parts(p => p.current));
  const previous = combineMetrics(parts(p => p.previous));
  const outcomes = brandMetrics(data, available);
  // Each platform has its own North Star (e.g. AdaptiBar: Google value, Meta checkouts), so cards say which channels they cover.
  const reporting = (m: ViewMetric) => available.filter(p => allowedFor(p).includes(m as Metric)).map(p => PLATFORM_LABELS[p.platform].replace(/ Ads$/, ''));
  const stats: KpiStat[] = (['impressions', 'clicks', 'ctr', ...outcomes] as ViewMetric[]).map(m => {
    const curr = metricValue(current, m), prev = metricValue(previous, m);
    const change = curr !== null && prev !== null && prev !== 0 ? (curr - prev) / Math.abs(prev) * 100 : null;
    const favorable = change !== null && (COSTS.has(m as Metric) ? change < 0 : change > 0);
    const missing = m === 'ctr' || m === 'impressions' || m === 'clicks' || m === 'spend' ? [] : available.filter(p => !allowedFor(p).includes(m as Metric)).map(p => PLATFORM_LABELS[p.platform].replace(/ Ads$/, ''));
    return { name: label(m) === 'Impr.' ? 'Impressions' : label(m), value: display(curr, m, currency), change: change === null ? '' : `${change > 0 ? '+' : ''}${change.toFixed(1)}%`, trend: change === null || change === 0 ? 'neutral' : favorable ? 'up' : 'down', color: 'text-brand-forest', icon: BarChart3, northStar: !['impressions', 'clicks', 'ctr', 'spend'].includes(m), note: missing.length ? (reporting(m).length ? `${reporting(m).join(' + ')} only` : `Not reported by ${missing.join(', ')}`) : undefined };
  });
  const chartMetrics: ViewMetric[] = [...outcomes.filter(m => m !== 'spend'), 'impressions', 'clicks', 'ctr'];
  const [selectedMetric, setSelectedMetric] = useState<ViewMetric>(() => chartMetrics[0] ?? 'impressions');
  const activeMetric = chartMetrics.includes(selectedMetric) ? selectedMetric : chartMetrics[0];
  const dates = [...new Set(available.flatMap(p => p.daily.map(d => d.date)))].sort();
  const timeSeries = dates.map(date => {
    const dayParts = available.flatMap(p => { const day = p.daily.find(d => d.date === date); return day ? [{ metrics: day.metrics, allowed: allowedFor(p) }] : []; });
    const day = combineMetrics(dayParts);
    return { date: date.slice(5), Spend: day.spend, Performance: metricValue(day, activeMetric) };
  });
  const campaignMetrics = (p: ProviderReport): Metric[] => [...new Set<Metric>([...metricsForBrand(data.brand, p.platform), ...(data.brand === 'barreview' ? ['cpp' as const] : data.brand === 'adaptibar' && p.platform !== 'meta' ? ['cpa' as const] : [])])];
  const missingSources = [...data.providers.filter(p => p.status !== 'available').map(p => PLATFORM_LABELS[p.platform].replace(/ Ads$/, '')), ...(data.brand === 'pe' ? ['Strafford Webinars'] : [])];
  return <div className="min-h-screen bg-gray-50/50">
    <header className="border-b border-gray-100 bg-white px-6 py-5"><div className="mx-auto max-w-7xl space-y-4"><div><h1 className="text-xl font-bold text-gray-900">{brand.name}</h1><p className="mt-0.5 text-sm text-gray-400">Performance Dashboard</p></div>
      <FilterBar effectiveFilters={f} channelOptions={[{ value: 'all', label: 'All Channels' }, ...BRAND_PLATFORMS[data.brand].map(value => ({ value, label: PLATFORM_LABELS[value] }))]} extraFilters={missingSources.length ? <span className="pb-2 text-xs text-gray-400">Not connected: {missingSources.join(', ')}</span> : undefined} />
    </div></header>
    <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
      <section aria-label="Monthly budget pacing" className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="mb-3 flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-gray-700">Budget Pacing</h2><p className="mt-0.5 text-xs text-gray-400">{pacing.window.start} – {pacing.window.end}</p></div>{spentPct !== null && <span className={`rounded-full px-2 py-1 text-xs font-semibold ${onPace ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{onPace ? 'On Track' : 'Behind Pace'}</span>}</div>
        <div className="mb-2 flex items-end justify-between gap-3"><div><span className="text-3xl font-bold text-gray-900">{money(pacing.spend, currency)}</span><span className="ml-1 text-sm text-gray-400">spent</span></div><div className="flex items-center gap-1 text-sm text-gray-500">of <strong className="text-gray-700">{pacing.budgetError ? 'Budget unavailable' : pacing.budget === null ? '—' : money(pacing.budget, currency)}</strong><BarbriBudgetEditor brand={data.brand} current={pacing.budget} monthStart={pacing.window.start} /></div></div>
        <div role="progressbar" aria-label="Monthly budget spent" aria-valuemin={0} aria-valuemax={100} aria-valuenow={spentPct === null ? 0 : Math.min(100, Math.max(0, spentPct))} className="relative mb-1 h-3 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full transition-all duration-500" style={{ width: `${spentPct === null ? 0 : Math.min(100, Math.max(0, spentPct))}%`, background: 'linear-gradient(90deg, #0B4A31, #1a7a52)' }} /><div title="Ideal pace" className="absolute top-0 bottom-0 w-0.5 bg-gray-400/60" style={{ left: `${Math.min(idealPct, 99)}%` }} /></div>
        <div className="flex justify-between text-xs text-gray-400"><span>{spentPct === null ? 'No budget set' : `${spentPct.toFixed(1)}% spent`}</span><span>{`${idealPct.toFixed(1)}% ideal pace`}</span></div>
        {pacing.excludedPlatforms.length > 0 && <p className="mt-2 text-xs text-amber-700">{pacing.excludedPlatforms.map(name => name.replace(/ Ads$/, '')).join(', ')} not included</p>}
      </section>
      {available.length > 0 ? <KpiCards stats={stats} variant="dashboard" /> : <p className="rounded-xl border border-gray-100 bg-white p-5 text-sm text-gray-500">No connected channel has data for this selection.</p>}
      <section className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold text-gray-700">Spend &amp; Performance</h3>
          <div role="group" aria-label="Chart metric" className="flex flex-wrap gap-1">{chartMetrics.map(m => <button key={m} type="button" aria-pressed={activeMetric === m} onClick={() => setSelectedMetric(m)} className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${activeMetric === m ? 'border-brand-forest bg-brand-forest/5 text-brand-forest' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>{label(m)}</button>)}</div>
        </div>
        {timeSeries.length === 0 ? <p className="text-sm text-gray-400">No daily data for the selected period.</p> : <ResponsiveContainer width="100%" height={260}><AreaChart data={timeSeries} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
          <defs><linearGradient id="barbriSpendGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#EB541E" stopOpacity={0.15} /><stop offset="95%" stopColor="#EB541E" stopOpacity={0} /></linearGradient><linearGradient id="barbriMetricGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0B4A31" stopOpacity={0.12} /><stop offset="95%" stopColor="#0B4A31" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" /><XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis yAxisId="spend" orientation="left" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} tickFormatter={v => money(Number(v), currency)} /><YAxis yAxisId="metric" orientation="right" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} tickFormatter={v => display(Number(v), activeMetric, currency)} />
          <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }} formatter={(value, name) => [display(value == null ? null : Number(value), name === 'Spend' ? 'spend' : activeMetric, currency), name === 'Spend' ? 'Spend' : label(activeMetric)]} /><Legend wrapperStyle={{ fontSize: 12 }} />
          <Area yAxisId="metric" type="monotone" dataKey="Performance" name={label(activeMetric)} stroke="#0B4A31" strokeWidth={2} fill="url(#barbriMetricGrad)" dot={false} connectNulls={false} /><Area yAxisId="spend" type="monotone" dataKey="Spend" stroke="#EB541E" strokeWidth={2} fill="url(#barbriSpendGrad)" dot={false} connectNulls={false} />
        </AreaChart></ResponsiveContainer>}
      </section>
      <Breakdown title="Campaign Performance" channel currency={null} metrics={[...new Set<ViewMetric>(['impressions', 'clicks', 'ctr', 'spend', ...data.providers.filter(p => p.current).flatMap(campaignMetrics)])]} rows={data.providers.flatMap(p => p.campaigns.map(row => ({ ...row, channel: PLATFORM_LABELS[p.platform], currency: p.currency, allowed: campaignMetrics(p) })))} />
      {data.brand === 'cls' && <Breakdown title="CLS product performance" nameLabel="Product" channel currency={null} metrics={['spend', 'leads', 'cpl', 'purchases']} rows={data.providers.flatMap(p => p.products.map(product => ({ ...product, channel: PLATFORM_LABELS[p.platform], currency: p.currency, allowed: metricsForBrand(data.brand, p.platform) })))} />}
      {data.brand === 'barreview' && data.outside.length > 0 && <section aria-label="Outside Bar Review pacing" className="space-y-3"><div><h2 className="text-sm font-semibold text-gray-700">Outside Bar Review pacing</h2><p className="mt-0.5 text-xs text-gray-400">FT_Leads and LinkedIn B2B have separate budgets and are not included above.</p></div>{data.outside.map(group => <Breakdown key={group.platform} title={`${PLATFORM_LABELS[group.platform]} · separate budget`} rows={group.campaigns} metrics={['spend', 'leads']} currency={group.currency} />)}</section>}
    </main>
  </div>;
}
