import { unstable_cache } from 'next/cache';
import { createServerSupabaseClient } from '@/lib/supabase-server';

export type SegmentName = 'SMB' | 'ABM' | 'FD360';

export type SegmentCounts = {
  leads: number;
  c_mql: number;
  c_sql: number;
  c_won: number;
  e_mql: number;
  e_sql: number;
  e_won: number;
};

export type SegmentCallCounts = { call_leads: number; call_e_won: number; call_c_won: number; meta_e_won: number; meta_c_won: number; enroll_e_won: number; enroll_c_won: number };

export type SegmentCampaignRow = SegmentCounts & SegmentCallCounts & {
  label: string;
  campaign_segment: string | null;
  spend: number | null;
  lead_actions: number | null;
  contact_actions: number | null;
  conversions: number | null;
  fleet100_leads: number;
  meta_forms: number | null;
  meta_found: number | null;
};

export type SegmentChannelRow = SegmentCounts & { channel: string };

export type SegmentReportData = {
  segment: SegmentName;
  window: { start: string; end: string };
  data_through: string | null;
  calls_valid_from: string;
  totals: SegmentCounts & SegmentCallCounts & { fleet100_leads: number; meta_credit_leads: number };
  meta_forms: { forms: number; found: number };
  segment_spend: number;
  campaigns: SegmentCampaignRow[];
  channels: SegmentChannelRow[];
  unmapped_spend: { campaign: string; spend: number }[];
};

/** Marketo summaries change nightly; each segment report is cached for 30 minutes per date range. Errors are never cached. */
const cachedReport = unstable_cache(
  async (segment: string, start: string, end: string) => {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_segment_report', { p_segment: segment, p_start: start, p_end: end });
    if (error || data == null) throw new Error(error?.message ?? 'empty result');
    return data as unknown;
  },
  ['prepass-segment-report-v1'],
  { revalidate: 1800, tags: ['prepass-segment-report'] },
);

/** One person, one segment: the segment of the campaign they were credited to (fleet size does not change it since 2026-12-04). */
export async function fetchPrepassSegmentReport(segment: SegmentName, start: string, end: string): Promise<SegmentReportData | null> {
  try {
    return (await cachedReport(segment, start, end)) as SegmentReportData;
  } catch {
    return null;
  }
}

export type SegmentExtras = {
  daily: { d: string; leads: number; mql: number; sql: number; won: number; spend: number }[];
  timing: { lead_to_mql: number | null; mql_to_sql: number | null; sql_to_won: number | null; lead_to_won: number | null };
  fleet: { band: string; leads: number; mql: number; sql: number; won: number }[];
  platforms: { platform: string; spend: number; clicks: number; impressions: number }[];
};

const cachedExtras = unstable_cache(
  async (segment: string, start: string, end: string) => {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_segment_extras', { p_segment: segment, p_start: start, p_end: end });
    if (error || data == null) throw new Error(error?.message ?? 'empty result');
    return data as unknown;
  },
  ['prepass-segment-extras-v1'],
  { revalidate: 1800, tags: ['prepass-segment-report'] },
);

/** Daily trend, stage timing, fleet size and platform split for one segment. */
export async function fetchPrepassSegmentExtras(segment: SegmentName, start: string, end: string): Promise<SegmentExtras | null> {
  try {
    return (await cachedExtras(segment, start, end)) as SegmentExtras;
  } catch {
    return null;
  }
}

export type SegmentProductRow = SegmentCounts & { product: string; spend: number; clicks: number; impressions: number };
export type SegmentMedia = { products: SegmentProductRow[]; campaigns: { label: string; clicks: number; impressions: number }[] };

const cachedMedia = unstable_cache(
  async (segment: string, start: string, end: string) => {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_segment_media', { p_segment: segment, p_start: start, p_end: end });
    if (error || data == null) throw new Error(error?.message ?? 'empty result');
    return data as unknown;
  },
  ['prepass-segment-media-v1'],
  { revalidate: 1800, tags: ['prepass-segment-report'] },
);

/** Results by product line, and clicks and impressions per campaign, for one segment. */
export async function fetchPrepassSegmentMedia(segment: SegmentName, start: string, end: string): Promise<SegmentMedia | null> {
  try {
    return (await cachedMedia(segment, start, end)) as SegmentMedia;
  } catch {
    return null;
  }
}

// ── Budget pacing: this month's spend by platform against the editable monthly budget ──
export type SegmentBudget = {
  focus: string;
  budget: number;
  googleBudgetSpent: number;
  metaBudgetSpent: number;
  stackadaptBudgetSpent: number;
};

export async function fetchPrepassSegmentBudget(segment: 'SMB' | 'ABM' | 'FD360'): Promise<SegmentBudget | null> {
  try {
    const db = createServerSupabaseClient();
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const yday = new Date(now);
    yday.setDate(yday.getDate() - 1);
    const ydayStr = yday.toISOString().split('T')[0];
    const monthEnd = ydayStr < monthStart ? monthStart : ydayStr;
    const { data: b } = await db.from('budgets').select('budget').eq('client', segment).single();
    // Same source as the rest of V2: raw Meta and Google spend, assigned to a segment by the campaign map.
    const { data: sp, error } = await db.rpc('prepass_segment_platform_spend', { p_segment: segment, p_start: monthStart, p_end: monthEnd });
    if (error) throw new Error(error.message);
    const spend = (sp ?? {}) as Record<string, number>;
    return {
      focus: segment,
      budget: Number((b as { budget?: number } | null)?.budget ?? 0),
      googleBudgetSpent: spend['Google'] ?? 0,
      metaBudgetSpent: spend['Meta'] ?? 0,
      stackadaptBudgetSpent: 0,
    };
  } catch {
    return null;
  }
}

// ── People a segment's campaigns produced that were counted in another segment. Empty since 2026-12-04 (segment = credited campaign's segment) ──
export type SegmentCrossover = { counted_in: string; leads: number; mql: number; won: number };

export async function fetchPrepassSegmentCrossover(segment: SegmentName, start: string, end: string): Promise<SegmentCrossover[]> {
  try {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_segment_crossover', { p_segment: segment, p_start: start, p_end: end });
    if (error) return [];
    return (data ?? []) as SegmentCrossover[];
  } catch {
    return [];
  }
}

// ── FD360 lead quality from Marketo's own status (leads move on to HubSpot, where stages are not visible) ──
export type Fd360Quality = {
  leads: number; disqualified: number; still_open: number; advanced: number; won: number;
  matured_leads: number; matured_disqualified: number;
};

// ── Leads with a fleet of 100+ vehicles and where they came from (any segment, unidentified ads, or not from ads). Not a segment. ──
export type Fleet100Group = 'SMB' | 'ABM' | 'FD360' | 'ADS_UNIDENTIFIED' | 'NOT_FROM_ADS';
export type Fleet100Summary = {
  window: { start: string; end: string };
  totals: { leads: number; mql: number; sql: number; won: number };
  by_group: { group: Fleet100Group; leads: number; mql: number; sql: number; won: number }[];
  top_sources: { group: Fleet100Group; source: string; leads: number; sql: number; won: number }[];
};

export async function fetchPrepassFleet100(start: string, end: string): Promise<Fleet100Summary | null> {
  try {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_fleet100_summary', { p_start: start, p_end: end });
    if (error || !data) return null;
    return data as unknown as Fleet100Summary;
  } catch {
    return null;
  }
}

export async function fetchPrepassFd360Quality(start: string, end: string): Promise<Fd360Quality | null> {
  try {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_fd360_quality', { p_start: start, p_end: end });
    if (error || !data) return null;
    return data as Fd360Quality;
  } catch {
    return null;
  }
}

// ── Ad results we can tell came from ads (click ID or paid UTM source) but cannot tie to a campaign or segment ──
export type UnidentifiedAdsRow = { platform: string; leads: number; c_mql: number; c_sql: number; c_won: number; e_mql: number; e_sql: number; e_won: number };
export type UnidentifiedAds = {
  window: { start: string; end: string };
  totals: Omit<UnidentifiedAdsRow, 'platform'>;
  by_platform: UnidentifiedAdsRow[];
  /** Lead source says Advertisement and nothing else: shown as a note, never added to ad totals. */
  possible: { e_won: number; c_won: number };
};

const cachedUnidentified = unstable_cache(
  async (start: string, end: string) => {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_unidentified_ads', { p_start: start, p_end: end });
    if (error || data == null) throw new Error(error?.message ?? 'empty result');
    return data as unknown;
  },
  ['prepass-unidentified-ads-v1'],
  { revalidate: 1800, tags: ['prepass-segment-report'] },
);

export async function fetchPrepassUnidentifiedAds(start: string, end: string): Promise<UnidentifiedAds | null> {
  try {
    return (await cachedUnidentified(start, end)) as UnidentifiedAds;
  } catch {
    return null;
  }
}

// ── How much of online enrollment can be tied to a campaign ──
export type EnrollmentTracking = { enrollments: number; captured: number; with_source_data: number; credited: number; won: number; won_credited: number };

export async function fetchPrepassEnrollmentTracking(start: string, end: string): Promise<EnrollmentTracking | null> {
  try {
    const { data, error } = await createServerSupabaseClient().rpc('prepass_enrollment_tracking', { p_start: start, p_end: end });
    if (error || !data) return null;
    return data as EnrollmentTracking;
  } catch {
    return null;
  }
}
