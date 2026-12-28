import { paidConversionText, paidConversionMetricLabels, type PaidConversionType } from '@/lib/spartaco-paid-conversion-labels';
import SpartacoPdfReport from '@/components/SpartacoPdfReport';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BarChart3, ClipboardList, TrendingUp } from 'lucide-react';
import { fetchSpartacoProductWrapup, type SpartacoProductWrapup, type WrapupPeriod } from '@/services/spartaco-product-wrapups';
import ProductTrendChart from '@/components/ProductTrendChart';
import SpartacoMetaAdsSection from '@/components/SpartacoMetaAdsSection';
import WrapupSourceMediumTable from '@/components/WrapupSourceMediumTable';
import ProductChannelKpiTable from '@/components/ProductChannelKpiTable';
import { requireClientAccess } from '@/lib/auth-guard';
import { fmtCompact, fmtCurrency, fmtNumber, fmtPercent } from '@/lib/utils';
import { buildProductChannelKpiRows } from '@/services/spartaco-product-channel-kpis';
import { buildWrapupMetricComparison, type WrapupCampaignComparisonMode } from '@/lib/spartaco-wrapup-comparison';

import DashboardXlsxDownloadButton from '@/components/DashboardXlsxDownloadButton';

function formatDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function rate(numerator: number, denominator: number) {
  return denominator > 0 ? numerator / denominator : 0;
}

function fmtCurrencyDecimal(value: number) {
  return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtRoas(value: number) {
  return `${value.toFixed(2)}x`;
}

function liftLabel(value: number | null) {
  if (value === null) return 'No activity';
  if (value === 0) return 'Flat';
  return `${value > 0 ? '+' : ''}${(value * 100).toFixed(1)}%`;
}

function campaignComparisonTitle(metric: string, mode: WrapupCampaignComparisonMode) {
  return mode === 'lift' ? `${metric} lift` : `Campaign ${metric.toLowerCase()} share`;
}

function campaignComparisonLabel(value: number | null, mode: WrapupCampaignComparisonMode) {
  if (value === null) return 'No activity';
  if (mode === 'share') return `${(value * 100).toFixed(1)}%`;
  return liftLabel(value);
}

function cplBenchmarkLabel(value: number | null) {
  if (value === null) return 'New activity from zero baseline';
  if (value === 0) return 'Flat';
  return `${value > 0 ? '+' : ''}${(value * 100).toFixed(1)}%`;
}

function PeriodCard({ period, paidConversionType }: { period: WrapupPeriod; paidConversionType?: PaidConversionType }) {
  const text = (label: string) => paidConversionText(label, paidConversionType);
  const summary = period.summary;
  const emailOpenRate = rate(summary.email_opens, summary.email_total_sent);
  const emailClickRate = rate(summary.email_clicks, summary.email_total_sent);
  const gscCtr = rate(summary.gsc_clicks, summary.gsc_impressions);

  const rows = [
    ['Ad spend', fmtCurrency(summary.ad_cost)],
    ['Ad impressions', fmtCompact(summary.ad_impressions)],
    ['Ad clicks', fmtNumber(summary.ad_clicks)],
    [text('Lead-focused results'), fmtNumber(summary.ad_conversions)],
    ['Ad ROAS', period.salesSpend > 0 ? fmtRoas(summary.ad_revenue / period.salesSpend) : '—'],
    ['GA4 sessions', fmtNumber(summary.ga4_sessions)],
    ['GA4 engaged sessions', fmtNumber(summary.ga4_engaged_sessions)],
    ['Online purchases', fmtNumber(summary.ga4_purchases)],
    ['Online revenue', fmtCurrency(summary.ga4_total_revenue)],
    ['Email sent', fmtNumber(summary.email_total_sent)],
    ['Email open rate', summary.email_total_sent > 0 ? fmtPercent(emailOpenRate) : '—'],
    ['Email click rate', summary.email_total_sent > 0 ? fmtPercent(emailClickRate) : '—'],
    ['GSC impressions', fmtCompact(summary.gsc_impressions)],
    ['GSC clicks', fmtNumber(summary.gsc_clicks)],
    ['GSC CTR', summary.gsc_impressions > 0 ? fmtPercent(gscCtr) : '—'],
    ['Query-visible keywords', fmtNumber(summary.gsc_keywords_ranked)],
    ['Social posts', fmtNumber(summary.social_post_count)],
    ['Social impressions', fmtCompact(summary.social_impressions)],
    ['Social interactions', fmtNumber(summary.social_interactions)],
  ];

  return (
    <div className={`rounded-3xl border bg-white p-5 shadow-sm ${period.key === 'during' ? 'border-indigo-200 ring-4 ring-indigo-50' : 'border-gray-100'}`}>
      <div className="mb-4">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-gray-400">{period.label}</p>
        <h3 className="mt-1 text-lg font-black text-brand-dark">{formatDate(period.start)} – {formatDate(period.end)}</h3>
      </div>
      <div className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 border-b border-gray-50 py-1.5 last:border-0">
            <span className="text-xs font-semibold text-gray-500">{label}</span>
            <span className="text-sm font-black text-brand-dark">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function share(numerator: number, denominator: number) {
  return denominator > 0 ? numerator / denominator : 0;
}

function AttributionBar({ paid, halo, total, paidLabel = 'Paid-attributed', haloLabel = 'Organic / halo' }: {
  paid: number;
  halo: number;
  total: number;
  paidLabel?: string;
  haloLabel?: string;
}) {
  const paidShare = share(paid, total);
  const haloShare = share(halo, total);
  return (
    <div className="mt-4">
      <div className="flex h-3 overflow-hidden rounded-full bg-gray-100">
        <div className="bg-indigo-600" style={{ width: `${Math.max(0, paidShare * 100)}%` }} />
        <div className="bg-emerald-500" style={{ width: `${Math.max(0, haloShare * 100)}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-gray-500">
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-indigo-600" />{paidLabel}: {fmtPercent(paidShare)}</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />{haloLabel}: {fmtPercent(haloShare)}</span>
      </div>
    </div>
  );
}

function TopLineDigitalScorecard({ period, paidConversionType }: { period: WrapupPeriod; paidConversionType?: PaidConversionType }) {
  const text = (label: string) => paidConversionText(label, paidConversionType);
  const summary = period.summary;
  const cards = [
    { label: 'Eyeballs', value: fmtCompact(summary.ad_impressions + summary.gsc_impressions), sub: `${fmtCompact(summary.ad_impressions)} paid impr. + ${fmtCompact(summary.gsc_impressions)} GSC impr.` },
    { label: 'Clicks', value: fmtNumber(summary.ad_clicks + summary.gsc_clicks + summary.email_clicks), sub: 'Paid + search + email clicks' },
    { label: 'Sessions', value: fmtNumber(summary.ga4_sessions), sub: 'GA4 campaign landing-page traffic' },
    { label: 'Engaged sessions', value: fmtNumber(summary.ga4_engaged_sessions), sub: 'Quality traffic signal' },
    { label: text('Tracked leads'), value: fmtNumber(summary.ad_conversions), sub: text('Lead-form/demo actions only') },
    { label: 'Online sales', value: fmtNumber(summary.ga4_purchases), sub: `Landing-page GA4 · ${fmtCurrency(summary.ga4_total_revenue)}` },
    { label: 'Email sends', value: fmtNumber(summary.email_total_sent), sub: `${fmtNumber(summary.email_opens)} opens · ${fmtNumber(summary.email_clicks)} clicks` },
    { label: 'Social', value: fmtCompact(summary.social_impressions), sub: `${fmtNumber(summary.social_post_count)} posts · ${fmtNumber(summary.social_interactions)} interactions` },
  ];

  return (
    <section className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-6 shadow-sm">
      <div className="mb-5">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-600">Campaign-Period Digital Impact</p>
        <h2 className="mt-1 text-xl font-black text-brand-dark">The top-line numbers we can prove</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-600">
          This roll-up focuses only on available marketing/dashboard data: eyeballs, clicks, campaign landing-page sessions, engaged sessions, {paidConversionType === 'checkout' ? 'checkout actions' : 'tracked leads'}, Act-On email activity, social activity, and GA4 online sales.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-emerald-100">
            <p className="text-[11px] font-black uppercase tracking-widest text-emerald-500">{card.label}</p>
            <p className="mt-2 text-2xl font-black text-brand-dark">{card.value}</p>
            <p className="mt-1 text-xs font-semibold leading-relaxed text-gray-500">{card.sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function PaidPerformanceScorecard({ data, paidConversionType }: { data: SpartacoProductWrapup['paidOverview']; paidConversionType?: PaidConversionType }) {
  const text = (label: string) => paidConversionText(label, paidConversionType);
  const benchmarkText = data.benchmarkCpl
    ? `${data.cplDelta !== null && data.cplDelta < 0 ? 'Better' : 'Higher'} than ${data.benchmarkProducts} other paid product ${data.benchmarkProducts === 1 ? 'benchmark' : 'benchmarks'} in this window`
    : 'Benchmark unavailable';

  const cards = [
    { label: 'Impressions', value: fmtCompact(data.impressions), sub: 'Paid reach' },
    { label: 'Clicks', value: fmtNumber(data.clicks), sub: `${fmtPercent(data.ctr)} CTR` },
    { label: 'CPC', value: fmtCurrencyDecimal(data.cpc), sub: 'Paid efficiency' },
    data.hasLeadCampaign
      ? { label: text('Leads'), value: fmtNumber(data.leads), sub: `${fmtCurrencyDecimal(data.cpl)} ${text('CPL')}` }
      : { label: text('Leads'), value: 'Not applicable', sub: text('No Lead campaign for this product') },
    data.cost > 0
      ? { label: 'Revenue', value: fmtCurrency(data.revenue), sub: `${fmtNumber(data.purchases)} ad-attributed sale${data.purchases === 1 ? '' : 's'}` }
      : { label: 'Revenue', value: 'Not applicable', sub: 'No paid spend in this window' },
    data.cost > 0
      ? { label: 'ROAS', value: fmtRoas(data.roas), sub: 'Ad-attributed revenue ÷ spend' }
      : { label: 'ROAS', value: 'Not applicable', sub: 'No paid spend in this window' },
  ];

  return (
    <section className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm">
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-indigo-500">Paid Performance Scorecard</p>
          <h2 className="mt-1 text-xl font-black text-brand-dark">Top-level paid advertising numbers</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-600">
            Quick read for the normal paid-media metrics before getting into the deeper wrap-up tables. Use the Product Performance page for filterable product/category comparisons and the paid pages for channel detail.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/spartaco/products" className="rounded-full bg-brand-dark px-4 py-2 text-xs font-black uppercase tracking-widest text-white">
            Product Performance
          </Link>
          <Link href="/dashboard/spartaco/all" className="rounded-full border border-gray-200 px-4 py-2 text-xs font-black uppercase tracking-widest text-gray-600">
            Paid Dashboard
          </Link>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl bg-slate-50 p-4 ring-1 ring-gray-100">
            <p className="text-[11px] font-black uppercase tracking-widest text-gray-400">{card.label}</p>
            <p className="mt-2 text-2xl font-black text-brand-dark">{card.value}</p>
            <p className="mt-1 text-xs font-semibold text-gray-500">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100">
        {paidConversionType === 'checkout' ? <p className="text-sm font-bold text-emerald-900">Checkout actions are not comparable to lead-cost benchmarks.</p> : <>
        {data.hasLeadCampaign ? (
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <p className="text-[11px] font-black uppercase tracking-widest text-emerald-500">Product CPL</p>
              <p className="mt-1 text-2xl font-black text-emerald-900">{fmtCurrencyDecimal(data.cpl)}</p>
            </div>
            <div>
              <p className="text-[11px] font-black uppercase tracking-widest text-emerald-500">Cross-product benchmark</p>
              <p className="mt-1 text-2xl font-black text-emerald-900">{data.benchmarkCpl ? fmtCurrencyDecimal(data.benchmarkCpl) : '—'}</p>
            </div>
            <div>
              <p className="text-[11px] font-black uppercase tracking-widest text-emerald-500">Benchmark read</p>
              <p className="mt-1 text-sm font-bold leading-relaxed text-emerald-900">
                {data.cplDelta !== null ? `${cplBenchmarkLabel(data.cplDelta)} vs benchmark. ` : ''}{benchmarkText}{data.cplRank ? `; CPL rank #${data.cplRank}.` : '.'}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm font-bold text-emerald-900">Not applicable — this product has no Lead campaign, so there is no CPL to benchmark.</p>
        )}
        </>}
      </div>
    </section>
  );
}

function LeadCaptureBreakdownSection({ rows, paidConversionType }: { rows: SpartacoProductWrapup['leadCaptureBreakdown']; paidConversionType?: PaidConversionType }) {
  const text = (label: string) => paidConversionText(label, paidConversionType);
  if (rows.length === 0) return null;

  const totalLeads = rows.reduce((sum, row) => sum + row.leads, 0);
  const totalSpend = rows.reduce((sum, row) => sum + row.cost, 0);

  return (
    <section className="rounded-3xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white p-6 shadow-sm">
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-600">{text('Lead Capture Breakdown')}</p>
          <h2 className="mt-1 text-xl font-black text-brand-dark">{text('Facebook lead ads vs on-site / Google actions')}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-600">
            {text('Quick campaign/platform split: Meta native lead forms are typically cheaper and lower-friction; Google/on-site actions are usually more expensive but can signal stronger intent.')}
          </p>
        </div>
        <div className="rounded-2xl bg-white px-4 py-3 text-right shadow-sm ring-1 ring-amber-100">
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-500">{text('Total paid lead capture')}</p>
          <p className="mt-1 text-2xl font-black text-brand-dark">{fmtNumber(totalLeads)}</p>
          <p className="text-xs font-semibold text-gray-500">{fmtCurrencyDecimal(totalSpend)} spend</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map((row) => {
          const leadShare = share(row.leads, totalLeads);
          return (
            <div key={row.key} className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-amber-100">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-widest text-amber-500">{paidConversionType === 'checkout' ? 'Checkout actions' : row.label}</p>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{paidConversionType === 'checkout' ? 'Platform-reported checkout actions. Not unique checkouts or purchases.' : row.description}</p>
                </div>
                <div className="rounded-2xl bg-amber-50 px-3 py-2 text-right ring-1 ring-amber-100">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-amber-500">{text('CPL')}</p>
                  <p className="text-xl font-black text-amber-900">{row.cpl !== null ? fmtCurrencyDecimal(row.cpl) : '—'}</p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{text('Leads')}</p>
                  <p className="text-xl font-black text-brand-dark">{fmtNumber(row.leads)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Spend</p>
                  <p className="text-xl font-black text-brand-dark">{fmtCurrency(row.cost)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Clicks</p>
                  <p className="text-xl font-black text-brand-dark">{fmtNumber(row.clicks)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Impr.</p>
                  <p className="text-xl font-black text-brand-dark">{fmtCompact(row.impressions)}</p>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-[11px] font-black uppercase tracking-widest text-gray-400">
                  <span>{text('Lead share')}</span>
                  <span>{fmtPercent(leadShare)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(0, leadShare * 100)}%` }} />
                </div>
              </div>

              <p className="mt-4 text-xs font-semibold leading-relaxed text-gray-500">
                Campaign{row.campaigns.length === 1 ? '' : 's'}: {row.campaigns.join(' · ')}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function OutcomeAttributionSnapshot({ attribution, paidConversionType }: { attribution: SpartacoProductWrapup['outcomeAttribution']; paidConversionType?: PaidConversionType }) {
  const text = (label: string) => paidConversionText(label, paidConversionType);
  const leadShare = share(attribution.paidTrackedLeads, attribution.totalTrackedLeads);
  return (
    <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-6 shadow-sm">
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.25em] text-indigo-500">Outcome Attribution</p>
          <h2 className="mt-2 text-xl font-black text-brand-dark">What ads directly drove — and what they helped create</h2>
        </div>
        <p className="max-w-xl text-sm leading-relaxed text-gray-600">
          Paid-platform outcomes and GA4 landing-page traffic use different attribution views. GA4 channel groups identify some paid traffic, but unclassified or referral sessions are not proof of organic activity or a marketing halo.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-indigo-100 xl:col-span-2">
          <p className="text-xs font-black uppercase tracking-widest text-gray-400">{text('Scheduled demos / tracked leads')}</p>
          <div className="mt-3 flex items-end justify-between gap-4">
            <div>
              <p className="text-4xl font-black text-brand-dark">{fmtNumber(attribution.totalTrackedLeads)}</p>
              <p className="mt-1 text-sm font-semibold text-gray-500">{text('total known tracked leads')}</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-black text-indigo-700">{fmtNumber(attribution.paidTrackedLeads)}</p>
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">paid-attributed</p>
            </div>
          </div>
          <AttributionBar
            paid={attribution.paidTrackedLeads}
            halo={attribution.nonPaidTrackedLeads ?? 0}
            total={attribution.totalTrackedLeads}
            haloLabel={attribution.nonPaidTrackedLeads === null ? text('Non-paid lead tracking unavailable') : text('Non-paid leads')}
          />
          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            {fmtPercent(leadShare)} of currently tracked {paidConversionType === 'checkout' ? 'checkout actions' : 'leads'} are paid-attributed. Non-paid {paidConversionType === 'checkout' ? 'checkout action' : 'lead'} counts are not separated in the current product-level data, so this card sticks to verified tracked conversions.
          </p>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-indigo-100">
          <p className="text-xs font-black uppercase tracking-widest text-gray-400">Sales signal</p>
          <p className="mt-3 text-4xl font-black text-brand-dark">{fmtNumber(attribution.totalOnlineSales)}</p>
          <p className="text-sm font-semibold text-gray-500">GA4 online sales</p>
          <div className="mt-4 rounded-2xl bg-indigo-50 p-3">
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Ad-attributed sales</p>
            <p className="mt-1 text-2xl font-black text-indigo-800">{fmtNumber(attribution.paidAttributedSales)}</p>
          </div>
          <p className="mt-3 text-xs text-gray-500">Online sales are partial; this dashboard only reports GA4 online purchases/revenue currently available.</p>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-indigo-100">
          <p className="text-xs font-black uppercase tracking-widest text-gray-400">Landing-page traffic</p>
          <p className="mt-3 text-4xl font-black text-brand-dark">{fmtNumber(attribution.totalSessions)}</p>
          <p className="text-sm font-semibold text-gray-500">campaign landing-page sessions during campaign</p>
          <AttributionBar paid={attribution.paidSessions} halo={attribution.haloSessions} total={attribution.totalSessions} paidLabel="GA4 paid channels" haloLabel="Not identified as paid" />
          <p className="mt-3 text-xs text-gray-500">{fmtNumber(attribution.haloSessions)} sessions are not identified as paid by GA4 channel grouping. This includes unknown attribution and potentially misclassified paid visits, not only organic traffic.</p>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-indigo-100">
          <p className="text-xs font-black uppercase tracking-widest text-gray-400">Engaged traffic</p>
          <p className="mt-3 text-4xl font-black text-brand-dark">{fmtNumber(attribution.totalEngagedSessions)}</p>
          <p className="text-sm font-semibold text-gray-500">engaged sessions during campaign</p>
          <AttributionBar paid={attribution.paidEngagedSessions} halo={attribution.haloEngagedSessions} total={attribution.totalEngagedSessions} paidLabel="GA4 paid channels" haloLabel="Not identified as paid" />
          <p className="mt-3 text-xs text-gray-500">Channel-classified engagement, not a causal or fully attributed split. Nonstandard UTMs can place paid visits in other channel groups.</p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl bg-white/70 p-4 text-sm leading-relaxed text-gray-700 ring-1 ring-indigo-100">
        <strong>Reading this comparison:</strong> Before, during and after totals describe observed activity, not a controlled incrementality test. Review campaign length, overlapping flights, attribution limitations and the report methodology before drawing causal conclusions.
      </div>
    </section>
  );
}

function ComparisonBars({ periods, paidConversionType }: { periods: WrapupPeriod[]; paidConversionType?: PaidConversionType }) {
  const text = (label: string) => paidConversionText(label, paidConversionType);
  const metrics = [
    { label: 'Ad Spend', key: 'ad_cost' as const, fmt: fmtCurrency, color: 'bg-brand-dark' },
    { label: 'Ad Impressions', key: 'ad_impressions' as const, fmt: fmtCompact, color: 'bg-indigo-500' },
    { label: 'Ad Clicks', key: 'ad_clicks' as const, fmt: fmtNumber, color: 'bg-indigo-400' },
    { label: text('Tracked Leads'), key: 'ad_conversions' as const, fmt: fmtNumber, color: 'bg-emerald-500' },
    { label: 'GA4 Sessions', key: 'ga4_sessions' as const, fmt: fmtNumber, color: 'bg-blue-500' },
    { label: 'Engaged Sessions', key: 'ga4_engaged_sessions' as const, fmt: fmtNumber, color: 'bg-sky-400' },
    { label: 'GSC Impressions', key: 'gsc_impressions' as const, fmt: fmtCompact, color: 'bg-orange-400' },
    { label: 'Social Impressions', key: 'social_impressions' as const, fmt: fmtCompact, color: 'bg-fuchsia-500' },
    { label: 'Social Interactions', key: 'social_interactions' as const, fmt: fmtNumber, color: 'bg-pink-400' },
  ];

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <div className="rounded-2xl bg-indigo-600 p-2 text-white"><BarChart3 className="h-4 w-4" /></div>
        <div>
          <h2 className="text-lg font-black text-brand-dark">Visual Lift by Period</h2>
          <p className="text-sm text-gray-500">Same locked windows, displayed as bars so the campaign-period lift is easier to see.</p>
        </div>
      </div>
      <div className="space-y-5">
        {metrics.map((m) => {
          const max = Math.max(...periods.map((p) => Number(p.summary[m.key]) || 0), 1);
          return (
            <div key={m.key}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-widest text-gray-400">{m.label}</p>
              </div>
              <div className="grid gap-2 md:grid-cols-3">
                {periods.map((period) => {
                  const value = Number(period.summary[m.key]) || 0;
                  const width = Math.max(4, (value / max) * 100);
                  return (
                    <div key={`${m.key}-${period.key}`} className="rounded-2xl bg-gray-50 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black uppercase tracking-widest text-gray-400">{period.label}</span>
                        <span className="text-sm font-black text-brand-dark">{m.fmt(value)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white">
                        <div className={`h-full rounded-full ${m.color}`} style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <div className="rounded-3xl border border-violet-100 bg-violet-50/40 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-violet-500">Email Activity</p>
              <p className="mt-1 text-sm text-gray-600">Act-On sends, opens, clicks, and rates by period.</p>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {periods.map((period) => {
              const sent = period.summary.email_total_sent;
              const opens = period.summary.email_opens;
              const clicks = period.summary.email_clicks;
              const openRate = rate(opens, sent);
              const clickRate = rate(clicks, sent);
              return (
                <div key={`email-${period.key}`} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-violet-100">
                  <p className="text-[11px] font-black uppercase tracking-widest text-violet-400">{period.label}</p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Sent</p>
                      <p className="text-lg font-black text-brand-dark">{fmtNumber(sent)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Opens</p>
                      <p className="text-lg font-black text-brand-dark">{fmtNumber(opens)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Open Rate</p>
                      <p className="text-lg font-black text-brand-dark">{sent > 0 ? fmtPercent(openRate) : '—'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Clicks</p>
                      <p className="text-lg font-black text-brand-dark">{fmtNumber(clicks)}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Click Rate</p>
                      <p className="text-lg font-black text-brand-dark">{sent > 0 ? fmtPercent(clickRate) : '—'}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function EmailDetailTable({ emails }: { emails: SpartacoProductWrapup['emailDetails'] }) {
  if (emails.length === 0) return null;

  return (
    <section className="rounded-3xl border border-violet-100 bg-white p-6 shadow-sm">
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-violet-500">Act-On Email Deep Dive</p>
          <h2 className="mt-1 text-lg font-black text-brand-dark">Email context and performance</h2>
        </div>
        <p className="max-w-xl text-sm leading-relaxed text-gray-500">
          Only campaign-window emails matching the product-specific naming rules for this report are included here. Generic brand, service, show follow-up, and unrelated product emails are excluded unless this report explicitly identifies them as related context.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {emails.slice(0, 3).map((email) => (
          <div key={email.id} className="rounded-2xl bg-violet-50/60 p-4 ring-1 ring-violet-100">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-violet-600 ring-1 ring-violet-100">
                {email.relevance}
              </span>
              <span className="text-xs font-bold text-gray-500">{formatDate(email.date)}</span>
            </div>
            <p className="text-sm font-black leading-snug text-brand-dark">{email.subjectLine}</p>
            <p className="mt-2 text-xs leading-relaxed text-gray-500">{email.name}</p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white p-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Sent</p>
                <p className="text-sm font-black text-brand-dark">{fmtCompact(email.totalSent)}</p>
              </div>
              <div className="rounded-xl bg-white p-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Open</p>
                <p className="text-sm font-black text-brand-dark">{fmtPercent(email.openRate)}</p>
              </div>
              <div className="rounded-xl bg-white p-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Click</p>
                <p className="text-sm font-black text-brand-dark">{fmtPercent(email.clickRate)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs font-black uppercase tracking-widest text-gray-400">
              <th className="pb-3 pr-4">Date</th>
              <th className="pb-3 pr-4">Email / subject</th>
              <th className="pb-3 pr-4">Relevance</th>
              <th className="pb-3 pr-4 text-right">Sent</th>
              <th className="pb-3 pr-4 text-right">Opens</th>
              <th className="pb-3 pr-4 text-right">Open rate</th>
              <th className="pb-3 pr-4 text-right">Clicks</th>
              <th className="pb-3 text-right">Click rate</th>
            </tr>
          </thead>
          <tbody>
            {emails.map((email) => (
              <tr key={`email-row-${email.id}`} className="border-b border-gray-50 last:border-0">
                <td className="py-3 pr-4 text-gray-500">{formatDate(email.date)}</td>
                <td className="py-3 pr-4">
                  <p className="font-black text-brand-dark">{email.subjectLine}</p>
                  <p className="mt-1 text-xs text-gray-500">{email.name}{email.emailId ? ` · ${email.emailId}` : ''}</p>
                </td>
                <td className="py-3 pr-4 text-xs font-bold text-violet-700">{email.relevance}</td>
                <td className="py-3 pr-4 text-right font-bold text-brand-dark">{fmtNumber(email.totalSent)}</td>
                <td className="py-3 pr-4 text-right text-gray-600">{fmtNumber(email.opens)}</td>
                <td className="py-3 pr-4 text-right text-gray-600">{fmtPercent(email.openRate)}</td>
                <td className="py-3 pr-4 text-right text-gray-600">{fmtNumber(email.clicks)}</td>
                <td className="py-3 text-right font-bold text-brand-dark">{fmtPercent(email.clickRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MetaAdPerformanceTable({ ads }: { ads: SpartacoProductWrapup['metaAds'] }) {
  if (ads.length === 0) return null;
  const topAds = ads.slice(0, 8);
  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <div className="rounded-2xl bg-slate-900 p-2 text-white"><TrendingUp className="h-4 w-4" /></div>
        <div>
          <h2 className="text-lg font-black text-brand-dark">Ads That Ran</h2>
          <p className="text-sm text-gray-500">Top Meta ads from the campaign, ranked by spend, with creative preview below.</p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs font-black uppercase tracking-widest text-gray-400">
              <th className="pb-3 pr-4">Ad</th>
              <th className="pb-3 pr-4">Campaign</th>
              <th className="pb-3 pr-4 text-right">Spend</th>
              <th className="pb-3 pr-4 text-right">Impr.</th>
              <th className="pb-3 pr-4 text-right">Clicks</th>
              <th className="pb-3 pr-4 text-right">Leads</th>
              <th className="pb-3 text-right">CPL</th>
            </tr>
          </thead>
          <tbody>
            {topAds.map((ad) => {
              const cpl = ad.leads > 0 ? ad.cost / ad.leads : 0;
              return (
                <tr key={ad.adId || `${ad.campaignName}-${ad.adName}`} className="border-b border-gray-50 last:border-0">
                  <td className="py-3 pr-4 font-bold text-brand-dark">{ad.adName || ad.headline || 'Unnamed ad'}</td>
                  <td className="py-3 pr-4 text-gray-500">{ad.campaignName}</td>
                  <td className="py-3 pr-4 text-right font-bold text-brand-dark">{fmtCurrency(ad.cost)}</td>
                  <td className="py-3 pr-4 text-right text-gray-600">{fmtCompact(ad.impressions)}</td>
                  <td className="py-3 pr-4 text-right text-gray-600">{fmtNumber(ad.clicks)}</td>
                  <td className="py-3 pr-4 text-right text-gray-600">{fmtNumber(ad.leads)}</td>
                  <td className="py-3 text-right font-bold text-brand-dark">{cpl > 0 ? fmtCurrency(cpl) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ExecutiveSummarySection({
  data,
  before,
  during,
  after,
  trafficComparison,
  engagementComparison,
}: {
  data: SpartacoProductWrapup;
  before: WrapupPeriod;
  during: WrapupPeriod;
  after: WrapupPeriod;
  trafficComparison: ReturnType<typeof buildWrapupMetricComparison>;
  engagementComparison: ReturnType<typeof buildWrapupMetricComparison>;
}) {
  const observedSessions = before.summary.ga4_sessions + during.summary.ga4_sessions + after.summary.ga4_sessions;
  const observedEngagedSessions = before.summary.ga4_engaged_sessions + during.summary.ga4_engaged_sessions + after.summary.ga4_engaged_sessions;

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <div className="rounded-2xl bg-brand-dark p-2 text-white"><ClipboardList className="h-4 w-4" /></div>
        <div>
          <h2 className="text-lg font-black text-brand-dark">Executive Summary</h2>
          <p className="text-sm text-gray-500">What happened, what worked, what did not, and how it should inform the next run.</p>
        </div>
      </div>

      <p className="text-base leading-relaxed text-gray-700">{data.config.executiveSummary}</p>
      {data.config.gscPageMetricsSnapshot && (
        <p className="mt-3 text-sm leading-relaxed text-gray-600">
          GSC clicks, impressions, CTR and impression-weighted position use finalized native page/day observations for the exact saved URLs and report windows, fetched {formatDate(data.config.gscPageMetricsSnapshot.fetchedAt.slice(0, 10))}. Keyword counts remain query-visible only; anonymized queries are not recoverable and query observations are never added to page totals. Missing page/day rows mean no observations returned by GSC, subject to its reporting limits, not proof of no search demand.
        </p>
      )}

      <div className="mt-5 grid gap-3 md:grid-cols-4">
        <div className="rounded-2xl bg-indigo-50 p-4 ring-1 ring-indigo-100">
          <p className="text-[11px] font-black uppercase tracking-widest text-indigo-500">{campaignComparisonTitle('Traffic', trafficComparison.campaignMode)}</p>
          <p className="mt-2 text-2xl font-black text-indigo-900">{campaignComparisonLabel(trafficComparison.campaignValue, trafficComparison.campaignMode)}</p>
          <p className="mt-1 text-xs font-semibold text-indigo-700">
            {trafficComparison.campaignMode === 'lift'
              ? `${fmtNumber(before.summary.ga4_sessions)} before → ${fmtNumber(during.summary.ga4_sessions)} during`
              : `${fmtNumber(during.summary.ga4_sessions)} of ${fmtNumber(observedSessions)} observed sessions occurred during the campaign`}
          </p>
        </div>
        <div className="rounded-2xl bg-sky-50 p-4 ring-1 ring-sky-100">
          <p className="text-[11px] font-black uppercase tracking-widest text-sky-500">{campaignComparisonTitle('Engaged traffic', engagementComparison.campaignMode)}</p>
          <p className="mt-2 text-2xl font-black text-sky-900">{campaignComparisonLabel(engagementComparison.campaignValue, engagementComparison.campaignMode)}</p>
          <p className="mt-1 text-xs font-semibold text-sky-700">
            {engagementComparison.campaignMode === 'lift'
              ? `${fmtNumber(before.summary.ga4_engaged_sessions)} before → ${fmtNumber(during.summary.ga4_engaged_sessions)} during`
              : `${fmtNumber(during.summary.ga4_engaged_sessions)} of ${fmtNumber(observedEngagedSessions)} observed engaged sessions occurred during the campaign`}
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100">
          <p className="text-[11px] font-black uppercase tracking-widest text-emerald-500">Traffic after campaign</p>
          <p className="mt-2 text-2xl font-black text-emerald-900">{liftLabel(trafficComparison.afterChange)}</p>
          <p className="mt-1 text-xs font-semibold text-emerald-700">{fmtNumber(during.summary.ga4_sessions)} during → {fmtNumber(after.summary.ga4_sessions)} after</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-100">
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Engagement after campaign</p>
          <p className="mt-2 text-2xl font-black text-slate-900">{liftLabel(engagementComparison.afterChange)}</p>
          <p className="mt-1 text-xs font-semibold text-slate-600">{fmtNumber(during.summary.ga4_engaged_sessions)} during → {fmtNumber(after.summary.ga4_engaged_sessions)} after</p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-3">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
          <p className="text-xs font-black uppercase tracking-widest text-emerald-600">What the sources support</p>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-emerald-900">
            {data.config.canClaim.slice(0, 3).map((claim) => <li key={claim}>{claim}</li>)}
          </ul>
        </div>

        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
          <p className="text-xs font-black uppercase tracking-widest text-indigo-600">Next-run actions</p>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-indigo-950">
            {data.config.recommendations.slice(0, 3).map((recommendation) => <li key={recommendation}>{recommendation}</li>)}
          </ul>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4">
          <p className="text-xs font-black uppercase tracking-widest text-sky-600">Claim guardrails</p>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-sky-950">
            {data.config.cannotClaim.slice(0, 3).map((claim) => <li key={claim}>{claim}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default async function SpartacoProductWrapupDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireClientAccess('spartaco');
  const { slug } = await params;
  const wrapup = await fetchSpartacoProductWrapup(slug);
  if (!wrapup) notFound();

  const data = wrapup as SpartacoProductWrapup;
  const during = data.periods.find((period) => period.key === 'during')!;
  const before = data.periods.find((period) => period.key === 'before')!;
  const after = data.periods.find((period) => period.key === 'after')!;

  const trafficComparison = buildWrapupMetricComparison(
    before.summary.ga4_sessions,
    during.summary.ga4_sessions,
    after.summary.ga4_sessions,
  );
  const engagementComparison = buildWrapupMetricComparison(
    before.summary.ga4_engaged_sessions,
    during.summary.ga4_engaged_sessions,
    after.summary.ga4_engaged_sessions,
  );
  const channelKpiRows = buildProductChannelKpiRows(
    during.summary,
    before.summary,
    during.sourceAvailability,
    before.sourceAvailability,
  ).map(row => row.channel === 'Paid Media' && row.metric === 'Leads'
    ? { ...row, metric: paidConversionText(row.metric, data.config.paidConversionType) } : row);
  const exportData = {
    filters: {
      brand: data.config.brand,
      product: data.config.product,
      start: data.config.beforeStart,
      end: data.config.afterEnd,
    },
    config: data.config,
    periodSummaries: data.periods.map(period => ({
      period: period.key,
      label: period.label,
      start: period.start,
      end: period.end,
      ...period.summary,
    })),
    periodSourceAvailability: data.periods.map(period => ({
      period: period.key,
      ...period.sourceAvailability,
    })),
    fullWindowTimeSeries: data.fullWindowTimeSeries,
    sourceMediumRows: data.sourceMediumRows,
    emailDetails: data.emailDetails,
    metaAds: data.metaAds,
    outcomeAttribution: data.outcomeAttribution,
    paidOverview: data.paidOverview,
    leadCaptureBreakdown: data.leadCaptureBreakdown,
  };

  return (
    <SpartacoPdfReport>
    <div data-pdf-ready={data.config.slug} className="space-y-8 pb-20">
      <Link href="/dashboard/spartaco/wrapups" className="inline-flex items-center gap-2 text-sm font-bold text-gray-500 hover:text-brand-dark">
        <ArrowLeft className="h-4 w-4" /> Back to Product Wrap-Ups
      </Link>

      <header className="rounded-[2rem] bg-gradient-to-br from-brand-dark to-slate-800 p-8 text-white shadow-xl">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.25em] text-white/50">Spartaco Product Wrap-Up</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight md:text-4xl">{data.config.campaignGroupName}</h1>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/75">
              Campaign ran {formatDate(data.config.campaignStart)} – {formatDate(data.config.campaignEnd)}. Comparison windows are locked to 4 weeks before, campaign period, and 4 weeks after so the story stays consistent without manual date/filter changes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3 text-sm font-black text-white ring-1 ring-white/15">
              {data.config.status}
            </div>

            <DashboardXlsxDownloadButton
              data={exportData}
              title={`Spartaco ${data.config.campaignGroupName} Wrap-Up`}
              className="border-white/20 bg-white text-brand-dark hover:bg-white/90"
            />
          </div>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10">
            <p className="text-xs font-bold uppercase tracking-widest text-white/45">Brand</p>
            <p className="mt-1 font-black">{data.config.brand}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10">
            <p className="text-xs font-bold uppercase tracking-widest text-white/45">Product</p>
            <p className="mt-1 font-black">{data.config.product}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10">
            <p className="text-xs font-bold uppercase tracking-widest text-white/45">Campaigns included</p>
            <p className="mt-1 font-black">{data.config.campaignNames.length}</p>
          </div>
        </div>
      </header>

      <ExecutiveSummarySection
        data={data}
        before={before}
        during={during}
        after={after}
        trafficComparison={trafficComparison}
        engagementComparison={engagementComparison}
      />

      <TopLineDigitalScorecard paidConversionType={data.config.paidConversionType} period={during} />

      <ProductChannelKpiTable
        rows={channelKpiRows}
        currentLabel="Campaign period"
        previousLabel="4w before"
      />

      <ProductTrendChart
        data={data.fullWindowTimeSeries}
        grain={data.fullWindowTimeSeriesGrain}
        dateRange={`${formatDate(data.config.beforeStart)} – ${formatDate(data.config.afterEnd)}`}
        metricLabelOverrides={paidConversionMetricLabels(data.config.paidConversionType)}
        defaultActiveMetrics={['ga4_sessions', 'ga4_engaged_sessions', 'ad_conversions', 'ga4_purchases', 'ad_purchases']}
      />

      <PaidPerformanceScorecard paidConversionType={data.config.paidConversionType} data={data.paidOverview} />

      <LeadCaptureBreakdownSection paidConversionType={data.config.paidConversionType} rows={data.leadCaptureBreakdown} />

      <OutcomeAttributionSnapshot paidConversionType={data.config.paidConversionType} attribution={data.outcomeAttribution} />

      <WrapupSourceMediumTable paidConversionType={data.config.paidConversionType} rows={data.sourceMediumRows} />

      <section>
        <div className="mb-4 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-indigo-600" />
          <h2 className="text-xl font-black text-brand-dark">Locked Before / During / After View</h2>
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          {data.periods.map((period) => <PeriodCard paidConversionType={data.config.paidConversionType} key={period.key} period={period} />)}
        </div>
      </section>

      <ComparisonBars paidConversionType={data.config.paidConversionType} periods={data.periods} />

      <EmailDetailTable emails={data.emailDetails} />

      <MetaAdPerformanceTable ads={data.metaAds} />
      <SpartacoMetaAdsSection brand={data.config.brand} mode={data.paidOverview.hasLeadCampaign && !data.paidOverview.hasSalesCampaign ? 'LEAD' : 'ALL'} ads={data.metaAds} />

      {data.config.caveats.length > 0 && (
        <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-200">
          <h2 className="text-lg font-black text-brand-dark">Methodology and attribution limitations</h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-gray-600">
            {data.config.caveats.map((caveat) => <li key={caveat}>{caveat}</li>)}
          </ul>
        </section>
      )}
    </div>
    </SpartacoPdfReport>
  );
}
