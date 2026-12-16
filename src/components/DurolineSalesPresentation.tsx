import React from 'react';
import { summarizeBuyerFit, type IndustryEvidence } from '../lib/duroline-buyer-fit';
import type { DurolineLead } from '@/lib/duroline-pipeline-types';
import { buildNinetyDayTrend, summarizeAnnualPurchases, summarizeCompanyEmailSignals, type AnnualPurchaseEvidence } from '../lib/duroline-sales-presentation';

const percent = (value: number | null) => value === null ? 'N/A' : `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value)}%`;
type Lead = DurolineLead & AnnualPurchaseEvidence & IndustryEvidence;

export default function DurolineSalesPresentation({ allLeads, cohortLeads, evaluatedAt, cohortLabel }: {
  allLeads: ReadonlyArray<Lead>; cohortLeads: ReadonlyArray<Lead>; evaluatedAt: string; cohortLabel: string;
}) {
  const trend = buildNinetyDayTrend(allLeads, evaluatedAt);
  const annual = summarizeAnnualPurchases(cohortLeads);
  const signals = summarizeCompanyEmailSignals(cohortLeads);
  const trade = summarizeBuyerFit(cohortLeads);
  const max = Math.max(1, ...trend.windows.map(window => window.count));
  return <section id="sales-opportunity" aria-labelledby="sales-opportunity-title" className="scroll-mt-6 space-y-5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 sm:p-7">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-forest">Demand → a measurable sales play</p>
      <h2 id="sales-opportunity-title" className="mt-2 text-2xl font-bold tracking-tight">The sales opportunity</h2>
      <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">Use the relevant or adjacent trade audience, lead flow and stated buying potential to prioritize followup, then measure what sales actually records.</p>
    </div>
    <article className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="sales-trend-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 id="sales-trend-title" className="font-bold">Last 90 days · lead volume</h3><p className="text-sm font-semibold text-brand-forest">{trend.total} opportunities</p></div>
      <p className="mt-2 text-xs leading-5 text-slate-500">Independent of selected cohort, owner and table search. Full snapshot · three equal 30-day windows · UTC dates inclusive. Current day is partial, through {evaluatedAt}; future timestamps and missing/invalid creation dates excluded.</p>
      <ol className="mt-5 grid gap-4 sm:grid-cols-3">{trend.windows.map((window, index) => <li key={window.start} className="rounded-lg bg-slate-50 p-4">
        <p className="text-xs text-slate-500">{window.start} → {window.end}</p><p className="mt-2 text-3xl font-bold tabular-nums">{window.count}</p>
        <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-brand-forest" style={{ width: `${window.count / max * 100}%` }} /></div>
        <p className="mt-2 text-xs text-slate-500">{index === 2 ? 'Latest 30 days · current day partial' : `Earlier 30-day window ${index + 1}`}</p>
      </li>)}</ol>
      {!trend.windows.length && <p className="mt-3 text-sm">N/A · evaluation date unavailable.</p>}
      <p className="mt-4 text-xs text-slate-600"><strong>{percent(trend.changePercentage)}</strong> change: latest versus preceding 30-day window. Zero baseline = N/A; no extrapolation of the partial day.</p>
    </article>
    <p className="text-xs font-semibold text-brand-forest">{cohortLabel} · The evidence panels below use all opportunities in this date cohort, unaffected by owner, category or table search.</p>
    <div className="grid gap-4 lg:grid-cols-2">
      <article className="rounded-xl border border-emerald-200 bg-white p-5" aria-labelledby="sales-trade-title">
        <h3 id="sales-trade-title" className="font-bold">Relevant or adjacent trade audience</h3>
        <p className="mt-1 text-xs text-slate-500">Broad trade evidence across submitted fields and reviewed business websites</p>
        <p className="mt-4 text-3xl font-bold text-brand-forest">{percent(trade.potentialTradePercentage)}</p>
        <p className="mt-2 text-sm font-semibold">{trade.potentialTrade} of {trade.total} all cohort opportunities</p>
        <p className="mt-4 text-sm text-slate-600">Direct HVAC/R or mechanical: {trade.categories.direct} · Adjacent trades: {trade.categories.adjacent}</p>
        <p className="mt-3 text-xs leading-5 text-slate-600">Possible air or service signals: {trade.categories.possible}, kept separate and excluded from this numerator. Unknown trade: {trade.categories.unknown} · Blank fields: {trade.categories.blank} · Evidence unavailable: {trade.categories.unavailable}.</p>
        <p className="mt-3 text-xs leading-5 text-slate-500">Each opportunity counts once, including explicit business signals in person-name and form-answer fields and reviewed business evidence. Trade relevance is not confirmed qualification or purchase. Missing evidence or no recognizable signal is not bad fit.</p>
      </article>
      <article className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-bold">Annual buying potential</h3><p className="mt-1 text-xs text-slate-500">Current self-reported line-set purchases per year</p>
        <p className="mt-4 text-3xl font-bold text-brand-forest">{percent(annual.fiftyPlusRespondentPercentage)} <span className="text-sm font-semibold">report 50+ / year</span></p>
        <p className="mt-2 text-xs leading-5 text-slate-600">{annual.fiftyPlus} of {annual.recognized} recognized respondents. Also {annual.fiftyPlus} of {annual.total} all cohort opportunities ({percent(annual.fiftyPlusCohortPercentage)}). Not a fixed benchmark or a share of unique buyers.</p>
        <dl className="mt-4 grid grid-cols-3 gap-2">{[['<50', annual.buckets.under50], ['50–150', annual.buckets['50to150']], ['150+', annual.buckets['150plus']]].map(([label, count]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-1 text-xl font-bold">{count}</dd></div>)}</dl>
        <p className="mt-4 text-xs leading-5 text-slate-600">Answered: {annual.answered} · recognized: {annual.recognized} · unrecognized answer: {annual.unrecognized} · no response in available field: {annual.missing} · Evidence unavailable: {annual.unavailable}.</p>
        <p className="mt-2 text-xs leading-5 text-slate-500">Unavailable legacy evidence is not a nonresponse. Exact range labels are exclusive; ambiguous values stay unrecognized. Answers are not verified purchases, orders or revenue, and may have changed since lead creation.</p>
      </article>
    </div>
    <details className="rounded-xl border border-slate-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-semibold">Supporting breakout: Company/email evidence</summary><p className="mt-1 text-xs text-slate-500">Company/email HVAC/R or mechanical signal</p>
        <p className="mt-4 text-xl font-semibold text-slate-700">{percent(signals.percentage)}</p>
        <p className="mt-2 text-sm font-semibold">{signals.signal} of {signals.total} all cohort opportunities</p>
        <p className="mt-4 text-xs leading-5 text-slate-600">Direct classifier hits in submitted company, companyName or email only; each opportunity counts once. Excludes person-name, form-answer, adjacent-trade and reviewed-web evidence from this numerator.</p>
        <p className="mt-3 text-xs leading-5 text-slate-500">Evidence unavailable: {signals.unavailable}. Legacy company-only evidence cannot assess email. Missing evidence or no recognizable signal is not bad fit; a trade signal is not verified buyer qualification.</p>
    </details>
    <aside className="rounded-xl bg-brand-forest p-5 text-white"><h3 className="font-bold">Agree the sales play</h3>
      <ol className="mt-3 grid gap-3 text-sm leading-6 sm:grid-cols-2"><li><strong>1 · Own the queue.</strong> Name an accountable owner and agree distributor versus direct-sales routing.</li><li><strong>2 · Set a contact target.</strong> Agree a response-time target and prioritize stated buying potential; validate need and timing on contact.</li><li><strong>3 · Record outcomes.</strong> Capture attempts, contact, route, qualification and won/lost outcomes consistently in the CRM.</li><li><strong>4 · Review the gap.</strong> Separate recorded awaiting-contact stages from a tracking or handoff gap. Missing matches or activity do not prove leads were never worked.</li></ol>
    </aside>
    <p className="text-xs leading-5 text-slate-500">Counts are HighLevel opportunities, not unique buyers or paid-attributed leads. Repeated contacts can appear more than once. Current answers and current CRM stages are not a historical conversion funnel.</p>
  </section>;
}
