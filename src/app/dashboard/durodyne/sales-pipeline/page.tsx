import Link from 'next/link';
import { redirect } from 'next/navigation';
import { durolineDefaultRangeSearch } from '@/lib/duroline-buyer-fit';
import { requireClientAccess } from '@/lib/auth-guard';
import { fetchDurolinePipelineSnapshot } from '@/services/duroline-pipeline-analytics';
import DurolineSalesPipelineClient from '@/components/DurolineSalesPipelineClient';
import DurolineExecutiveSummary from '@/components/DurolineExecutiveSummary';
import { enrichReviewedBusinesses } from '@/lib/duroline-business-evidence';

export const dynamic = 'force-dynamic';

export default async function DurolineSalesPipelinePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireClientAccess('durodyne');
  const params = await searchParams;
  const evaluatedAt = new Date().toISOString();
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? '' : value ?? '';
  const detailed = first(params.view) === 'detail';
  // The presentation is a fixed 90-day view. Legacy cohort controls belong only to operational detail.
  const defaultRange = detailed ? durolineDefaultRangeSearch(params, evaluatedAt) : null;
  if (defaultRange) redirect(`/dashboard/durodyne/sales-pipeline?view=detail&${defaultRange}`);
  const result = await fetchDurolinePipelineSnapshot();
  if (result.status !== 'ready') {
    return <main className="mx-auto max-w-5xl px-4 py-12 sm:px-8">
      <Link href="/dashboard/durodyne" className="text-sm font-semibold text-brand-forest">← Duro Dyne performance</Link>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-orange">Duro Line sales pipeline</p>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">Pipeline data is unavailable</h1>
        <p className="mt-3 max-w-xl text-slate-600">{result.status === 'missing'
          ? 'The first complete pipeline snapshot has not been published yet.'
          : 'The latest pipeline snapshot could not be loaded or validated. Please try again later.'} No lead counts or sales totals are shown until a valid snapshot is available.</p>
      </section>
    </main>;
  }
  const snapshot = { ...result.snapshot, leads: enrichReviewedBusinesses(result.snapshot.leads, process.env.DUROLINE_REVIEWED_BUSINESSES_JSON) };
  if (!detailed) return <DurolineExecutiveSummary snapshot={snapshot} capturedAt={result.capturedAt} evaluatedAt={evaluatedAt} />;
  return <DurolineSalesPipelineClient snapshot={snapshot} capturedAt={result.capturedAt}
    start={first(params.start)} end={first(params.end)} evaluatedAt={evaluatedAt} />;
}
