import React from 'react';
import Link from 'next/link';
import type { DurolinePipelineSnapshot } from '@/lib/duroline-pipeline-types';
import { buildDurolineExecutiveSummary } from '../lib/duroline-executive-summary';
import DurolineDailyLeadChart from './DurolineDailyLeadChart';

const percentage = (value: number | null) => value === null ? 'N/A' : `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value)}%`;
const count = (value: number) => new Intl.NumberFormat('en-US').format(value);
const date = (value: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));

function Card({ label, value, detail, kind }: { label: string; value: string; detail: string; kind: string }) {
  return <article data-executive-metric={kind} className={`min-w-0 rounded-2xl border bg-white p-5 ${kind === 'leads' ? 'col-span-2 sm:col-span-1' : ''} ${kind === 'mql' ? 'border-emerald-300 ring-1 ring-emerald-100' : 'border-slate-200'}`}>
    <h2 className="text-sm font-semibold text-slate-600">{label}</h2>
    <p data-metric-value className={`mt-4 text-4xl font-bold tracking-tight tabular-nums ${kind === 'mql' ? 'text-brand-forest' : 'text-slate-900'}`}>{value}</p>
    <p className="mt-3 text-xs leading-5 text-slate-500">{detail}</p>
  </article>;
}

/** Server-rendered aggregates only. Raw lead records are not passed to the chart/browser. */
export default function DurolineExecutiveSummary({ snapshot, capturedAt, evaluatedAt }: {
  snapshot: DurolinePipelineSnapshot; capturedAt: string; evaluatedAt: string;
}) {
  const model = buildDurolineExecutiveSummary(snapshot, evaluatedAt);
  const purchase = model.purchase;
  const capture = Math.min(Date.parse(capturedAt), Date.parse(snapshot.capturedAt));
  const stale = !Number.isFinite(capture) || Date.parse(evaluatedAt) - capture > 2 * 60 * 60 * 1000;
  return <main data-executive-summary className="mx-auto max-w-[1500px] space-y-6 px-4 py-7 text-slate-900 sm:px-8 sm:py-9">
    <header>
      <Link href="/dashboard/durodyne" className="text-sm font-medium text-slate-500 hover:text-brand-forest">← Duro Dyne performance</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">Duro Line · Sales opportunity</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Lead demand &amp; sales opportunity</h1>
      <p className="mt-3 text-sm text-slate-500">Last 90 days · {model.valid ? `${date(model.start)} to ${date(model.end)}` : 'Date unavailable'} · UTC</p>
      <p className="mt-1 text-xs text-slate-400">Snapshot: {Number.isFinite(capture) ? `${date(new Date(capture).toISOString())}, ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(capture))} UTC` : 'Unavailable'}</p>
    </header>

    {stale && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">This snapshot is more than 2 hours old or its capture time is unavailable. Values reflect the saved data, not live CRM activity.</p>}
    {!model.valid && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">The reporting date is unavailable. No audience or purchase percentages can be established.</p>}

    <section data-executive-insights aria-label="Insights and sales decision" className="grid gap-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:grid-cols-2 sm:p-6">
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-brand-forest">What we’re seeing</h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">{model.totalLeads > 0 ? <><strong>{count(model.totalLeads)} leads</strong> arrived on {model.activeDays} of the last 90 days. <strong>{percentage(model.mqlPercentage)}</strong> show target-audience fit.</> : 'No leads are recorded in this 90-day window.'} {purchase.respondents > 0 ? <><strong>{percentage(purchase.fiftyPlusPercentage)}</strong> of {purchase.respondents} buying-volume respondents report purchasing 50+ line sets per year, challenging a blanket “small buyers” assumption.</> : 'Buying-volume evidence is not yet available for this cohort.'}</p>
      </div>
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-brand-forest">The gap to close</h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">{model.matchedWonDeals === 0 ? 'No currently won MMC deal has a verified match to this lead cohort.' : `${model.matchedWonDeals} currently won MMC ${model.matchedWonDeals === 1 ? 'deal has' : 'deals have'} verified matches to this lead cohort.`} Relevant demand and stated buying potential need a clear sales path: <strong>agree an owner, routing and a followup target, then record outcomes.</strong></p>
        <p className="mt-2 text-xs leading-5 text-slate-500">Unmatched or unrecorded sales may exist; this is not proof that no sales occurred.</p>
      </div>
    </section>

    <section aria-label="90-day opportunity scorecards" data-executive-scorecards className="grid grid-cols-2 gap-3 xl:grid-cols-5">
      <Card kind="leads" label="Total leads" value={model.valid ? count(model.totalLeads) : 'N/A'} detail="Last 90 days" />
      <Card kind="mql" label="MQL fit" value={percentage(model.mqlPercentage)} detail={`${count(model.mqlCount)} of ${count(model.totalLeads)} leads · Target-audience match`} />
      <Card kind="under50" label="Under 50 / year" value={percentage(purchase.under50)} detail={`${purchase.under50Count} of ${purchase.respondents} respondents`} />
      <Card kind="50to150" label="50–150 / year" value={percentage(purchase.from50to150)} detail={`${purchase.from50to150Count} of ${purchase.respondents} respondents`} />
      <Card kind="150plus" label="150+ / year" value={percentage(purchase.over150)} detail={`${purchase.over150Count} of ${purchase.respondents} respondents`} />
    </section>
    <p className="!mt-3 text-xs leading-5 text-slate-500">Buyer-size percentages use {purchase.respondents} recognized respondents, not all {count(model.totalLeads)} leads. Small, self-reported sample; {purchase.missing} without a response, {purchase.unavailable} with unavailable evidence{purchase.unrecognized > 0 ? `, ${purchase.unrecognized} unrecognized answers` : ''}. Range labels follow the form options.</p>

    <section aria-labelledby="daily-leads-title" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="daily-leads-title" className="text-lg font-bold">Lead volume over time</h2>
        <p className="text-xs text-slate-500">Daily leads · Last 90 days</p>
      </div>
      {model.valid ? <DurolineDailyLeadChart days={model.days} /> : <p className="py-12 text-center text-sm text-slate-500">Daily volume unavailable.</p>}
      <p className="mt-2 text-xs text-slate-400">Zero-lead days are included. Today is partial, through the saved snapshot.</p>
    </section>
    <footer className="flex flex-wrap items-start justify-between gap-3 text-xs leading-5 text-slate-400">
      <p className="max-w-4xl">MQL fit is trade-audience evidence, not confirmed purchase intent or a CRM qualification stage. Counts are opportunities, not unique buyers or paid attribution. Current matched CRM outcomes are not historical conversions.</p>
      <Link href="/dashboard/durodyne/sales-pipeline?view=detail" className="shrink-0 font-medium text-slate-500 hover:text-brand-forest">Operational detail</Link>
    </footer>
  </main>;
}
