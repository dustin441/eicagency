import ReportingV2Shell from '@/components/ReportingV2Shell';
import FilterBar from '@/components/FilterBar';
import { SegmentTab } from '@/components/PrepassSegmentReport';
import { Suspense } from 'react';
import PrepassSegmentCreatives from '@/components/PrepassSegmentCreatives';
import { requireClientAccess } from '@/lib/auth-guard';
import { BudgetPacing } from '@/components/FocusDashboardClient';
import { createClient } from '@/utils/supabase/server';
import { updatePrepassBudget } from '../../actions';
import { paramsFromSearch } from '@/services/analytics';
import PrepassComplianceQuality from '@/components/PrepassComplianceQuality';
import { fetchPrepassFd360Quality, fetchPrepassSegmentBudget, fetchPrepassSegmentExtras, fetchPrepassSegmentMedia, fetchPrepassSegmentReport } from '@/services/prepass-segment-report';

export default async function ReportingV2CompliancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireClientAccess('prepass');
  const sp = await searchParams;
  const params = paramsFromSearch(sp);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from('profiles').select('role').eq('id', user.id).single() : { data: null };
  const isAdmin = profile?.role === 'super_admin' || profile?.role === 'agency';
  const [data, comp, extras, compExtras, media, budget, quality, compQuality] = await Promise.all([
    fetchPrepassSegmentReport('FD360', params.start, params.end),
    fetchPrepassSegmentReport('FD360', params.compStart, params.compEnd),
    fetchPrepassSegmentExtras('FD360', params.start, params.end),
    fetchPrepassSegmentExtras('FD360', params.compStart, params.compEnd),
    fetchPrepassSegmentMedia('FD360', params.start, params.end),
    fetchPrepassSegmentBudget('FD360'),
    fetchPrepassFd360Quality(params.start, params.end),
    fetchPrepassFd360Quality(params.compStart, params.compEnd),
  ]);
  const view = sp.view === 'cohort' ? 'cohort' : 'events';
  return (
    <ReportingV2Shell title="Compliance" description="Compliance campaigns: spend, leads and MQLs from Marketo. Their sales close in HubSpot, not Marketo, so judge them on leads, MQLs and lead quality.">
      <FilterBar showChannel={false} />
      {budget && budget.budget > 0 && <BudgetPacing d={budget} isAdmin={isAdmin} updateBudget={updatePrepassBudget} />}
      {data && <PrepassComplianceQuality q={quality} spend={data.segment_spend} compQ={compQuality} compSpend={comp?.segment_spend} />}
      {data ? (
        <SegmentTab data={data} comp={comp} extras={extras} compExtras={compExtras} media={media} view={view} basePath="/dashboard/reporting-v2/compliance" search={sp} />
      ) : (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">This segment report is not available right now. Existing PrePass reports are unaffected.</section>
      )}
      <Suspense fallback={<p className="text-xs text-gray-500">Loading ad creatives…</p>}>
        <PrepassSegmentCreatives segment="FD360" params={params} />
      </Suspense>
    </ReportingV2Shell>
  );
}
