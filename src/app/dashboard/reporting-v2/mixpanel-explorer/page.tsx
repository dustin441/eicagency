import { notFound } from 'next/navigation';
import ReportingV2Shell from '@/components/ReportingV2Shell';
import { requireClientAccess } from '@/lib/auth-guard';
import { createClient } from '@/utils/supabase/server';

// Temporary admin-only page: lists what the PrePass Mixpanel project records (events, their fields, and any campaign-like values),
// so we can tell whether app installs and ad source can be seen. Uses the same read-only service account as App Performance.
export const dynamic = 'force-dynamic';

const BASE = 'https://mixpanel.com/api/2.0';
const INTEREST = /install|open|launch|first|welcome|session|attribut|sign|register|download|enroll/i;
const CAMPAIGNISH = /utm|campaign|source|medium|referr|install|attribut|channel|network|adjust|appsflyer|gclid|fbclid/i;

async function mp(path: string, params: Record<string, string>, auth: string) {
  const res = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, { headers: { Authorization: auth }, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

export default async function MixpanelExplorerPage() {
  await requireClientAccess('prepass');
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from('profiles').select('role').eq('id', user.id).single() : { data: null };
  if (!(profile?.role === 'super_admin' || profile?.role === 'agency')) notFound();

  const username = process.env.PREPASS_MIXPANEL_SERVICE_ACCOUNT_USERNAME?.trim();
  const secret = process.env.PREPASS_MIXPANEL_SERVICE_ACCOUNT_SECRET?.trim();
  const project_id = process.env.PREPASS_MIXPANEL_PROJECT_ID?.trim() || '3991098';
  if (!username || !secret) return <ReportingV2Shell title="Mixpanel explorer" description="Not configured."><p className="text-sm">Mixpanel service account is not set in this environment.</p></ReportingV2Shell>;
  const auth = `Basic ${Buffer.from(`${username}:${secret}`).toString('base64')}`;

  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const lines: string[] = [];
  try {
    const names: string[] = await mp('/events/names', { project_id, type: 'general', limit: '255' }, auth);
    // 30-day total per event
    const counts: Record<string, number> = {};
    for (let i = 0; i < names.length; i += 25) {
      const batch = names.slice(i, i + 25);
      const r = await mp('/events', { project_id, event: JSON.stringify(batch), type: 'general', unit: 'month', from_date: from, to_date: to }, auth).catch(() => null);
      const vals = r?.data?.values ?? {};
      for (const n of batch) counts[n] = Object.values((vals[n] ?? {}) as Record<string, number>).reduce((s, v) => s + v, 0);
    }
    lines.push(`Project ${project_id}, ${from} to ${to}. ${names.length} events.`, '', 'ALL EVENTS (30-day count):');
    for (const n of [...names].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))) lines.push(`  ${n}: ${counts[n] ?? '?'}`);
    lines.push('', 'EVENTS OF INTEREST, with their fields and campaign-like values:');
    for (const n of names.filter((x) => INTEREST.test(x)).slice(0, 25)) {
      const props = await mp('/events/properties/top', { project_id, event: n, limit: '60' }, auth).catch(() => ({}));
      const keys = Object.keys(props);
      lines.push('', `* ${n}`, `    fields: ${keys.join(', ') || '(none returned)'}`);
      for (const k of keys.filter((x) => CAMPAIGNISH.test(x)).slice(0, 8)) {
        const vals: string[] = await mp('/events/properties/values', { project_id, event: n, name: k, limit: '8' }, auth).catch(() => []);
        lines.push(`    ${k} values: ${vals.join(' | ')}`);
      }
    }
  } catch (e) {
    lines.push(`Error: ${(e as Error).message}`);
  }
  return (
    <ReportingV2Shell title="Mixpanel explorer" description="Admin-only, temporary. What the PrePass app records in Mixpanel.">
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-gray-100 bg-white p-4 text-xs leading-5">{lines.join('\n')}</pre>
    </ReportingV2Shell>
  );
}
