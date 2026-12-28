'use client';

import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, Clock3, Info, Target } from 'lucide-react';
import FilterBar from '@/components/FilterBar';
import { MetaAdPreviews } from '@/components/AdPreviews';
import type { KangDashboardData } from '@/services/kang-analytics';
import type { KangMetrics, KangPerformance } from '@/services/kang-metrics';

type Column = { key: keyof KangMetrics; label: string; format: 'money' | 'number' | 'percent'; detail: string };
const columns: Column[] = [
  { key: 'conversions', label: 'Meta-reported conversions', format: 'number', detail: 'Website Lead event · 7-day click attribution' },
  { key: 'costPerConversion', label: 'Cost per conversion', format: 'money', detail: 'Selected spend / conversions' },
  { key: 'conversionRate', label: 'Conversion rate', format: 'percent', detail: 'Conversions / link clicks' },
  { key: 'cost', label: 'Spend', format: 'money', detail: 'Meta media spend · USD' },
  { key: 'impressions', label: 'Impressions', format: 'number', detail: 'Times ads were shown' },
];
const trafficColumns: Column[] = [
  { key: 'link_clicks', label: 'Link clicks', format: 'number', detail: 'Link clicks, not all clicks' },
  { key: 'linkCtr', label: 'Link CTR', format: 'percent', detail: 'Link clicks / impressions' },
  { key: 'linkCpc', label: 'CPC (link)', format: 'money', detail: 'Spend / link clicks' },
  { key: 'landing_page_views', label: 'Landing page views', format: 'number', detail: 'Meta-reported page loads' },
  { key: 'costPerLpv', label: 'Cost per LPV', format: 'money', detail: 'Spend / landing page views' },
];
// Keep headline scorecards independent of the conversion-first performance tables.
const headlineColumns: Column[] = [
  { key: 'impressions', label: 'Impressions', format: 'number', detail: 'Times ads were shown' },
  { key: 'link_clicks', label: 'Clicks', format: 'number', detail: 'Link clicks, not all clicks' },
  { key: 'linkCtr', label: 'CTR', format: 'percent', detail: 'Link clicks / impressions' },
  { key: 'cost', label: 'Spend', format: 'money', detail: 'Meta media spend · USD' },
  { key: 'conversions', label: 'Conversions', format: 'number', detail: 'Website Lead event · 7-day click attribution' },
  { key: 'costPerConversion', label: 'Cost per conversion', format: 'money', detail: 'Selected spend / conversions' },
];
function format(value: number | string | null, kind: Column['format']) {
  if (value === null || typeof value !== 'number') return 'N/A';
  if (kind === 'percent') return `${value.toFixed(2)}%`;
  return value.toLocaleString('en-US', kind === 'money' ? { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });
}
function MetricCards({ metrics, fields }: { metrics: KangMetrics; fields: Column[] }) {
  return <>{fields.map((col, index) => <div key={col.key} className={`min-w-0 rounded-3xl border p-5 shadow-sm ${index === 0 ? 'border-brand-forest/15 bg-brand-forest/5' : 'border-gray-100 bg-white'}`}><p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">{col.label}</p><p className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-brand-dark">{format(metrics[col.key], col.format)}</p><p className="mt-2 text-xs text-gray-500">{col.detail}</p></div>)}</>;
}
function PerformanceTable({ title, rows }: { title: string; rows: KangPerformance[] }) {
  const [page, setPage] = useState(0), pageSize = 15;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const visible = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  return <section className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
    <div className="border-b border-gray-100 px-6 py-5 sm:px-8"><h2 className="text-lg font-bold text-brand-dark">{title}</h2><p className="mt-1 text-xs text-gray-500">Selected-period totals · Sorted by spend · {rows.length} items</p></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[950px] text-sm"><caption className="sr-only">{title}. Conversion performance for the selected dates.</caption><thead><tr className="bg-gray-50 text-[10px] uppercase tracking-wider text-gray-500"><th scope="col" className="px-6 py-4 text-left">Name</th>{columns.map(col => <th scope="col" key={col.key} className="whitespace-nowrap px-4 py-4 text-right">{col.label}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{visible.map(row => <tr key={row.id} className="hover:bg-gray-50/70"><th scope="row" className="max-w-80 px-6 py-4 text-left font-semibold text-brand-dark"><span className="block break-words">{row.name}</span>{row.parent && <span className="mt-1 block break-words text-xs font-normal text-gray-500">{row.parent}</span>}</th>{columns.map(col => <td key={col.key} className="whitespace-nowrap px-4 py-4 text-right tabular-nums text-gray-600">{format(row[col.key], col.format)}</td>)}</tr>)}</tbody></table></div>
    {!rows.length && <p className="px-6 py-10 text-center text-sm text-gray-500">No source rows available for this selection.</p>}
    {rows.length > pageSize && <div className="flex items-center justify-between border-t border-gray-100 px-6 py-4 text-xs text-gray-500"><span>Page {currentPage + 1} of {Math.ceil(rows.length / pageSize)}</span><div className="flex gap-2"><button className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button><button className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={(currentPage + 1) * pageSize >= rows.length} onClick={() => setPage(currentPage + 1)}>Next</button></div></div>}
  </section>;
}
export default function KangDashboardClient({ data }: { data: KangDashboardData }) {
  const { params, summary } = data;
  const dailyByDate = new Map(data.daily.map(point => [point.date, point]));
  const chart = [], cursor = new Date(`${params.start}T00:00:00Z`), end = new Date(`${params.end}T00:00:00Z`);
  for (; cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const date = cursor.toISOString().slice(0, 10);
    chart.push(dailyByDate.get(date) ?? { date, cost: null, conversions: null });
  }
  const updated = data.updatedAt ? new Date(data.updatedAt).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : 'Unavailable';
  return <div className="space-y-6 pb-10">
    <header className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between"><div><span className="inline-flex items-center gap-2 rounded-full bg-brand-forest/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-brand-forest"><Target className="h-3.5 w-3.5" /> Meta conversion report</span><h1 className="mt-3 text-3xl font-bold tracking-tight text-brand-dark">Kang Foods</h1><p className="mt-2 text-sm text-gray-500">Conversion performance for Buffalo Wild Wings GO Fremont.</p></div><FilterBar showChannel={false} showCompare={false} /></header>
    <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-2xl border border-gray-100 bg-white px-5 py-4 text-xs text-gray-500"><span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand-forest" /><strong className="font-semibold text-gray-700">{params.start} to {params.end}</strong> inclusive · America/Los_Angeles</span><span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4" />Newest selected source update: {updated}</span></div>
    {data.status !== 'ready' && <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"><h2 className="font-bold">{data.status === 'unavailable' ? 'Reporting source unavailable' : 'No source rows in this date range'}</h2><p className="mt-1">{data.status === 'unavailable' ? 'The reporting source could not be read. No partial totals are displayed. Ask your agency team to check the reporting sync.' : 'This is missing source coverage, not confirmation of zero delivery. Try another range or check the reporting sync.'}</p></div>}
    <section aria-label="Meta conversion headline metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6"><MetricCards metrics={summary} fields={headlineColumns} /></section>
    <p className="rounded-2xl border border-brand-forest/10 bg-brand-forest/5 px-5 py-4 text-xs leading-5 text-gray-600">Primary conversion: Meta website Lead event. Action: <span className="break-all font-mono">{summary.conversion_action_type ?? 'Unavailable'}</span>. Attribution: 7-day click. These are platform-reported events, not confirmed orders, revenue or store visits. Spend includes every campaign with source rows in the selected dates, including any traffic-campaign overlap.</p>
    <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8"><h2 className="text-lg font-bold text-brand-dark">Daily conversions &amp; spend</h2><p className="mt-1 text-xs text-gray-500">Daily source rows · USD spend on left axis · Conversions on right</p>{data.daily.length ? <div className="mt-6 h-80"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={chart} margin={{ left: 0, right: 0, top: 5, bottom: 5 }}><CartesianGrid strokeDasharray="3 3" stroke="#f1f3f5" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={date => String(date).slice(5)} /><YAxis yAxisId="spend" tick={{ fontSize: 11 }} tickFormatter={value => `$${value}`} /><YAxis yAxisId="conversions" orientation="right" tick={{ fontSize: 11 }} /><Tooltip labelFormatter={label => `Date: ${label}`} formatter={(value, name) => [value == null ? 'N/A' : format(Number(value), name === 'Spend' ? 'money' : 'number'), name]} /><Legend wrapperStyle={{ fontSize: 12, paddingTop: 14 }} /><Bar yAxisId="spend" dataKey="cost" name="Spend" fill="#0B4A31" radius={[4, 4, 0, 0]} maxBarSize={42} /><Line yAxisId="conversions" dataKey="conversions" name="Meta-reported conversions" stroke="#EB541E" strokeWidth={2.5} connectNulls={false} /></ComposedChart></ResponsiveContainer></div> : <div className="flex h-64 items-center justify-center text-sm text-gray-500">Daily chart is unavailable without source rows.</div>}<p className="mt-4 text-xs text-gray-500">{data.daily.length} of {chart.length} selected dates have source rows. Missing dates are left blank, not counted as zero-delivery days. Row presence does not prove every ad has synced.</p></section>
    <details className="rounded-3xl border border-gray-100 bg-white p-6"><summary className="cursor-pointer text-sm font-bold text-brand-dark">Traffic diagnostics</summary><p className="my-4 text-xs text-gray-500">Supporting delivery metrics, not the campaign&apos;s primary result.</p><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><MetricCards metrics={summary} fields={trafficColumns} /></div></details>
    <nav aria-label="Report sections" className="flex flex-wrap gap-3 text-sm font-semibold text-brand-forest"><a href="#kang-performance" className="rounded-full border border-gray-200 bg-white px-4 py-2">Performance tables</a><a href="#kang-creatives" className="rounded-full border border-gray-200 bg-white px-4 py-2">Creative performance</a></nav>
    <div id="kang-performance" className="scroll-mt-6"><PerformanceTable title="Campaign performance" rows={data.campaigns} /></div><PerformanceTable title="Ad set performance" rows={data.adsets} /><PerformanceTable title="Ad performance" rows={data.ads} />
    <section id="kang-creatives" aria-label="Creative performance" className="scroll-mt-6 space-y-4"><p className="rounded-2xl border border-gray-100 bg-gray-50 px-5 py-4 text-xs leading-5 text-gray-600">Creative images and copy show the current ad, not a historical snapshot. Metrics reflect only {params.start} to {params.end}. Missing previews do not remove ads or change totals. Conversion rate uses link clicks as the denominator.</p>{data.creativeMetadataStatus === 'unavailable' && data.status === 'ready' && <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">Creative metadata is temporarily unavailable. Selected-period performance is unchanged.</p>}{data.creatives.length ? <MetaAdPreviews creatives={data.creatives} title="Creative performance" description="Selected-period Meta conversions by ad" advertiserName="Kang Foods" metricMode="traffic" showConversionMetrics defaultSort="conversions" showAdIdentity previewLimit={null} /> : <div className="rounded-3xl border border-gray-100 bg-white p-8 text-sm text-gray-500"><h2 className="mb-2 text-lg font-bold text-brand-dark">Creative performance</h2>No ad performance source rows available for this selection.</div>}</section>
    <aside className="rounded-3xl border border-gray-100 bg-gray-50 p-6 text-sm text-gray-600"><h2 className="flex items-center gap-2 font-bold text-brand-dark"><Info className="h-4 w-4 text-brand-forest" /> What this report measures</h2><ul className="mt-3 space-y-2 text-xs leading-5"><li>Meta only. The active conversion campaign sends visitors to the agency&apos;s Fremont landing page before corporate ordering or directions. The event name alone does not establish a submitted lead or completed purchase.</li><li>Only the canonical website Lead action is counted. Meta&apos;s lead aliases and separate InitiateCheckout events are not added to the primary conversion total.</li><li>Cost per conversion = total selected spend / conversions. Conversion rate = conversions / link clicks. Rates use summed numerators and denominators, not averages of row-level rates.</li><li>N/A means missing coverage, a missing metric, or an undefined rate. Reported zeros remain zero. Reach is not summed.</li><li>Default scope: conversion-campaign launch December 9, 2026 through yesterday in America/Los_Angeles. Historical traffic from November 19 remains available using the date filter. Totals reflect available rows, not guaranteed complete ingestion.</li></ul></aside>
  </div>;
}
