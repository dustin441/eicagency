import { createSpartacoSupabaseClient } from '@/lib/spartaco-supabase-server';
import { computeCompDates, getPresetDates, toIsoDate } from '@/lib/date-utils';
import { buildNsiConversionBreakout, isNsiMetaLeadRow, splitNsiConversions, type NsiConversionBreakout } from '@/lib/nsi-conversion-metrics';

export type { NsiConversionBreakout } from '@/lib/nsi-conversion-metrics';

export type NsiObjective = 'all' | 'direct_response' | 'awareness';

export type NsiFilterParams = {
  start: string;
  end: string;
  compStart: string;
  compEnd: string;
  compMode: 'prev_period' | 'prev_year' | 'custom';
  channel: string;
  campaignType: string;
  campaign: string;
  torpedo: string;
  objective: NsiObjective;
};

// Campaigns are tagged "[Awareness]" in their name by the client when they run a
// brand-awareness push instead of a direct-response campaign. Everything else is
// Direct Response. This is a literal tag match — never infer objective from spend,
// conversions, or campaign type.
const AWARENESS_TAG_PATTERN = /\[awareness\]/i;
const TRAILING_TAG_PATTERN = /\s*\[[^[\]]*\]\s*$/;

export function isNsiAwarenessCampaign(campaignName: string | null | undefined): boolean {
  return AWARENESS_TAG_PATTERN.test(campaignName?.trim() ?? '');
}

// The [Awareness] tag only lives on the ad-platform campaign name (Google Ads /
// LinkedIn). GA4 session data is tracked by a separate UTM value that is never
// retagged when a campaign is renamed, so a GA4 row for the same campaign never
// carries the tag. Rather than hand-maintain a list of UTM values to treat as
// Awareness (which breaks the moment a new campaign is tagged), we lean on
// `sub_campaign` — a grouping key the refresh job already derives identically
// from every source table's campaign name (Google Ads, LinkedIn, Meta, GA4,
// publishers). If any row in a `sub_campaign` bucket is tagged, every row in
// that bucket — regardless of source — is Awareness. Self-maintaining: works
// for any future tagged campaign with no code changes.
export function computeAwarenessSubCampaigns(
  rows: { campaign_name: string; sub_campaign: string | null }[]
): Set<string> {
  const set = new Set<string>();
  for (const r of rows) {
    if (r.sub_campaign && r.sub_campaign !== PLACEHOLDER && isNsiAwarenessCampaign(r.campaign_name)) {
      set.add(r.sub_campaign);
    }
  }
  return set;
}

export function isNsiAwarenessRow(
  row: { campaign_name: string; sub_campaign: string | null },
  awarenessSubCampaigns: Set<string>
): boolean {
  if (isNsiAwarenessCampaign(row.campaign_name)) return true;
  return Boolean(row.sub_campaign && awarenessSubCampaigns.has(row.sub_campaign));
}

// Strips a trailing "[Tag]" (e.g. "[AWARENESS]") for the sole purpose of merging
// a campaign's ad-platform row (tagged) with its GA4 session row (untagged) into
// one line in the Campaign Performance table. Never used for objective
// classification — only for display grouping.
function campaignMergeKey(campaignName: string): string {
  return campaignName.replace(TRAILING_TAG_PATTERN, '').trim();
}

type NsiRow = {
  date: string;
  campaign_name: string;
  ad_channel: string | null;
  ad_type: string | null;
  type: string | null;
  torpedo: string | null;
  sub_campaign: string | null;
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  // Subset of `conversions` (Google Ads hs_form_submission action). See splitNsiConversions.
  hubspot_conversions: number;
  sessions: number;
  engaged_sessions: number;
  total_users: number;
};

export type NsiSummary = {
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  sessions: number;
  engagedSessions: number;
  totalUsers: number;
  ctr: number;
  cpc: number;
  submittalRate: number;
  engagementRate: number;
  costPerEngagedSession: number;
  costPerConversion: number;
};

export type NsiTimePoint = {
  label: string;
  spend: number;
  impressions: number;
  clicks: number;
  sessions: number;
  engagedSessions: number;
  conversions: number;
  submittalRate: number;
  ctr: number;
  engagementRate: number;
  costPerEngagedSession: number;
  costPerConversion: number;
};

export type NsiConversionTableFields = {
  websiteClicks: number;
  prevWebsiteClicks: number;
  websiteCost: number;
  prevWebsiteCost: number;
  websiteConversions: number;
  prevWebsiteConversions: number;
  productSubmittals: number;
  prevProductSubmittals: number;
  hubspotFormFills: number;
  prevHubspotFormFills: number;
  metaClicks: number;
  prevMetaClicks: number;
  metaCost: number;
  prevMetaCost: number;
  metaLeads: number;
  prevMetaLeads: number;
};

export type NsiChannelRow = {
  channel: string;
  impressions: number;
  prevImpressions: number;
  clicks: number;
  prevClicks: number;
  cost: number;
  prevCost: number;
  conversions: number;
  prevConversions: number;
  sessions: number;
  prevSessions: number;
  engagedSessions: number;
  prevEngagedSessions: number;
} & NsiConversionTableFields;

export type NsiCampaignRow = {
  campaign: string;
  channel: string;
  torpedo: string;
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  sessions: number;
  engagedSessions: number;
};

export type NsiAudienceTypeRow = {
  audienceType: string;
  suppressComparison?: boolean;
  impressions: number;
  prevImpressions: number;
  clicks: number;
  prevClicks: number;
  cost: number;
  prevCost: number;
  conversions: number;
  prevConversions: number;
  sessions: number;
  prevSessions: number;
  engagedSessions: number;
  prevEngagedSessions: number;
} & NsiConversionTableFields;

export type NsiCampaignTypeRow = {
  campaignType: string;
  impressions: number;
  prevImpressions: number;
  clicks: number;
  prevClicks: number;
  cost: number;
  prevCost: number;
  conversions: number;
  prevConversions: number;
  sessions: number;
  prevSessions: number;
  engagedSessions: number;
  prevEngagedSessions: number;
} & NsiConversionTableFields;

export type NsiSubCampaignRow = {
  subCampaign: string;
  impressions: number;
  prevImpressions: number;
  clicks: number;
  prevClicks: number;
  cost: number;
  prevCost: number;
  conversions: number;
  prevConversions: number;
  sessions: number;
  prevSessions: number;
  engagedSessions: number;
  prevEngagedSessions: number;
} & NsiConversionTableFields;

export type NsiSubCampaignNote = { name: string; note: string };

export type NsiPerformanceNote = {
  id: string;
  periodLabel: string;
  overall: string;
  subCampaignNotes: NsiSubCampaignNote[];
  updatedAt: string;
};

export type NsiDashboardData = {
  filterParams: NsiFilterParams;
  channels: string[];
  campaignTypes: string[];
  torpedoes: string[];
  campaigns: string[];
  summary: NsiSummary;
  prevSummary: NsiSummary;
  conversionBreakout: NsiConversionBreakout;
  prevConversionBreakout: NsiConversionBreakout;
  timeSeries: NsiTimePoint[];
  channelRows: NsiChannelRow[];
  audienceTypeRows: NsiAudienceTypeRow[];
  campaignTypeRows: NsiCampaignTypeRow[];
  subCampaignRows: NsiSubCampaignRow[];
  campaignRows: NsiCampaignRow[];
  submittalDataWarning: boolean;
  contractorComparisonWarning: boolean;
  performanceNote: NsiPerformanceNote | null;
};

export function nsiParamsFromSearch(
  p: Record<string, string | undefined>,
  defaultPreset: Parameters<typeof getPresetDates>[0] = 'last30'
): NsiFilterParams {
  const { start: defStart, end: defEnd } = getPresetDates(defaultPreset)!;
  const start = p.start ?? defStart;
  const end = p.end ?? defEnd;
  const compMode = (p.comp_mode as NsiFilterParams['compMode']) ?? 'prev_period';

  let compStart: string;
  let compEnd: string;
  if (compMode === 'custom' && p.comp_start && p.comp_end) {
    compStart = p.comp_start;
    compEnd = p.comp_end;
  } else if (compMode === 'prev_year') {
    const computed = computeCompDates(start, end, 'prev_year');
    compStart = p.comp_start ?? computed.compStart;
    compEnd = p.comp_end ?? computed.compEnd;
  } else {
    const computed = computeCompDates(start, end, 'prev_period');
    compStart = p.comp_start ?? computed.compStart;
    compEnd = p.comp_end ?? computed.compEnd;
  }

  return {
    start,
    end,
    compStart,
    compEnd,
    compMode,
    channel: p.channel ?? 'all',
    campaignType: p.campaign_type ?? 'all',
    campaign: p.campaign ?? 'all',
    torpedo: p.torpedo ?? 'all',
    objective: (p.objective as NsiObjective) ?? 'all',
  };
}

const SUBMITTAL_TRACKING_START = '2026-01-01';
const CONTRACTOR_CAMPAIGN_START = '2026-01-01';

const PAGE_SIZE = 1000;

async function fetchPaged<T>(
  build: (from: number, to: number) => Promise<{ data: T[] | null; error?: { message?: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message ?? 'Query failed');
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

function normalize(rows: NsiRow[]): NsiRow[] {
  return rows.map((r) => ({
    ...r,
    impressions: Number(r.impressions) || 0,
    clicks: Number(r.clicks) || 0,
    cost: Number(r.cost) || 0,
    conversions: Number(r.conversions) || 0,
    hubspot_conversions: Number(r.hubspot_conversions) || 0,
    sessions: Number(r.sessions) || 0,
    engaged_sessions: Number(r.engaged_sessions) || 0,
    total_users: Number(r.total_users) || 0,
  }));
}

// Zero out conversions for any row before the submittal tracking start date.
// Tracking was not reliable until Q1 2026 so pre-2026 conversion numbers are
// misleading and must not appear in any metric.
function applySubmittalCutoff(rows: NsiRow[]): NsiRow[] {
  return rows.map((r) =>
    r.date < SUBMITTAL_TRACKING_START ? { ...r, conversions: 0, hubspot_conversions: 0 } : r
  );
}

function summarize(rows: NsiRow[]): NsiSummary {
  const impressions = rows.reduce((s, r) => s + r.impressions, 0);
  const clicks = rows.reduce((s, r) => s + r.clicks, 0);
  const cost = rows.reduce((s, r) => s + r.cost, 0);
  const conversions = rows.reduce((s, r) => s + r.conversions, 0);
  const sessions = rows.reduce((s, r) => s + r.sessions, 0);
  const engagedSessions = rows.reduce((s, r) => s + r.engaged_sessions, 0);
  const totalUsers = rows.reduce((s, r) => s + r.total_users, 0);
  return {
    impressions,
    clicks,
    cost,
    conversions,
    sessions,
    engagedSessions,
    totalUsers,
    ctr: impressions > 0 ? clicks / impressions : 0,
    cpc: clicks > 0 ? cost / clicks : 0,
    submittalRate: clicks > 0 ? conversions / clicks : 0,
    engagementRate: sessions > 0 ? engagedSessions / sessions : 0,
    costPerEngagedSession: engagedSessions > 0 ? cost / engagedSessions : 0,
    costPerConversion: conversions > 0 ? cost / conversions : 0,
  };
}

function weekStart(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toIsoDate(d);
}

function labelForBucket(bucket: string, grain: 'day' | 'week' | 'month'): string {
  if (grain === 'day') {
    return new Date(`${bucket}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (grain === 'week') {
    const s = new Date(`${bucket}T12:00:00`);
    const e = new Date(`${bucket}T12:00:00`);
    e.setDate(e.getDate() + 6);
    return `${s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
  return new Date(`${bucket}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function buildTimeSeries(rows: NsiRow[], start: string, end: string): NsiTimePoint[] {
  const span = Math.round(
    (new Date(end + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 86400000
  );
  const grain: 'day' | 'week' | 'month' = span <= 30 ? 'day' : span <= 90 ? 'week' : 'month';

  const map = new Map<string, NsiRow>();
  for (const row of rows) {
    const bucket =
      grain === 'day' ? row.date :
      grain === 'week' ? weekStart(row.date) :
      row.date.slice(0, 7);

    const existing = map.get(bucket);
    if (!existing) {
      map.set(bucket, { ...row });
    } else {
      map.set(bucket, {
        ...existing,
        impressions: existing.impressions + row.impressions,
        clicks: existing.clicks + row.clicks,
        cost: existing.cost + row.cost,
        conversions: existing.conversions + row.conversions,
        sessions: existing.sessions + row.sessions,
        engaged_sessions: existing.engaged_sessions + row.engaged_sessions,
        total_users: existing.total_users + row.total_users,
      });
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, agg]) => {
      const s = summarize([agg]);
      return {
        label: labelForBucket(bucket, grain),
        spend: agg.cost,
        impressions: agg.impressions,
        clicks: agg.clicks,
        sessions: agg.sessions,
        engagedSessions: agg.engaged_sessions,
        conversions: agg.conversions,
        submittalRate: s.submittalRate,
        ctr: s.ctr,
        engagementRate: s.engagementRate,
        costPerEngagedSession: s.costPerEngagedSession,
        costPerConversion: s.costPerConversion,
      };
    });
}

function emptyConversionTableFields(): NsiConversionTableFields {
  return {
    websiteClicks: 0,
    prevWebsiteClicks: 0,
    websiteCost: 0,
    prevWebsiteCost: 0,
    websiteConversions: 0,
    prevWebsiteConversions: 0,
    productSubmittals: 0,
    prevProductSubmittals: 0,
    hubspotFormFills: 0,
    prevHubspotFormFills: 0,
    metaClicks: 0,
    prevMetaClicks: 0,
    metaCost: 0,
    prevMetaCost: 0,
    metaLeads: 0,
    prevMetaLeads: 0,
  };
}

function applyConversionTableFields(entry: NsiConversionTableFields, row: NsiRow, isPrev: boolean) {
  const split = splitNsiConversions(row);
  if (isNsiMetaLeadRow(row)) {
    if (isPrev) {
      entry.prevMetaClicks += row.clicks;
      entry.prevMetaCost += row.cost;
      entry.prevMetaLeads += split.metaLeads;
    } else {
      entry.metaClicks += row.clicks;
      entry.metaCost += row.cost;
      entry.metaLeads += split.metaLeads;
    }
    return;
  }

  // Website Conversions is always derived from its two subtypes so the
  // aggregate and the split columns can never drift apart.
  const websiteConversions = split.productSubmittals + split.hubspotFormFills;
  if (isPrev) {
    entry.prevWebsiteClicks += row.clicks;
    entry.prevWebsiteCost += row.cost;
    entry.prevWebsiteConversions += websiteConversions;
    entry.prevProductSubmittals += split.productSubmittals;
    entry.prevHubspotFormFills += split.hubspotFormFills;
  } else {
    entry.websiteClicks += row.clicks;
    entry.websiteCost += row.cost;
    entry.websiteConversions += websiteConversions;
    entry.productSubmittals += split.productSubmittals;
    entry.hubspotFormFills += split.hubspotFormFills;
  }
}

function buildChannelRows(current: NsiRow[], previous: NsiRow[]): NsiChannelRow[] {
  const map = new Map<string, NsiChannelRow>();

  function apply(rows: NsiRow[], isPrev: boolean) {
    for (const row of rows) {
      const ch = row.ad_channel ?? 'Unknown';
      const entry = map.get(ch) ?? {
        channel: ch,
        impressions: 0, prevImpressions: 0,
        clicks: 0, prevClicks: 0,
        cost: 0, prevCost: 0,
        conversions: 0, prevConversions: 0,
        sessions: 0, prevSessions: 0,
        engagedSessions: 0, prevEngagedSessions: 0,
        ...emptyConversionTableFields(),
      };
      if (isPrev) {
        entry.prevImpressions += row.impressions;
        entry.prevClicks += row.clicks;
        entry.prevCost += row.cost;
        entry.prevConversions += row.conversions;
        entry.prevSessions += row.sessions;
        entry.prevEngagedSessions += row.engaged_sessions;
      } else {
        entry.impressions += row.impressions;
        entry.clicks += row.clicks;
        entry.cost += row.cost;
        entry.conversions += row.conversions;
        entry.sessions += row.sessions;
        entry.engagedSessions += row.engaged_sessions;
      }
      applyConversionTableFields(entry, row, isPrev);
      map.set(ch, entry);
    }
  }

  apply(current, false);
  apply(previous, true);

  return Array.from(map.values()).sort((a, b) => b.cost - a.cost);
}

const PLACEHOLDER = 'Default text if none found';

const AUDIENCE_TYPE_ORDER = ['Contractor', 'Distributor'];

function buildAudienceTypeRows(
  current: NsiRow[],
  previous: NsiRow[],
  suppressContractorComparison: boolean
): NsiAudienceTypeRow[] {
  const map = new Map<string, NsiAudienceTypeRow>();

  function apply(rows: NsiRow[], isPrev: boolean) {
    for (const row of rows) {
      const raw = row.type?.trim();
      if (!raw) continue;
      const label = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
      if (label === 'Contractor' && row.date < CONTRACTOR_CAMPAIGN_START) continue;
      if (label === 'Contractor' && isPrev && suppressContractorComparison) continue;
      const entry = map.get(label) ?? {
        audienceType: label,
        suppressComparison: label === 'Contractor' && suppressContractorComparison,
        impressions: 0, prevImpressions: 0,
        clicks: 0, prevClicks: 0,
        cost: 0, prevCost: 0,
        conversions: 0, prevConversions: 0,
        sessions: 0, prevSessions: 0,
        engagedSessions: 0, prevEngagedSessions: 0,
        ...emptyConversionTableFields(),
      };
      if (isPrev) {
        entry.prevImpressions     += row.impressions;
        entry.prevClicks          += row.clicks;
        entry.prevCost            += row.cost;
        entry.prevConversions     += row.conversions;
        entry.prevSessions        += row.sessions;
        entry.prevEngagedSessions += row.engaged_sessions;
      } else {
        entry.impressions     += row.impressions;
        entry.clicks          += row.clicks;
        entry.cost            += row.cost;
        entry.conversions     += row.conversions;
        entry.sessions        += row.sessions;
        entry.engagedSessions += row.engaged_sessions;
      }
      applyConversionTableFields(entry, row, isPrev);
      map.set(label, entry);
    }
  }

  apply(current, false);
  apply(previous, true);

  // Fixed order first, then any unexpected values alphabetically
  const ordered = AUDIENCE_TYPE_ORDER.map((t) => map.get(t)).filter(Boolean) as NsiAudienceTypeRow[];
  const extra = Array.from(map.values()).filter((r) => !AUDIENCE_TYPE_ORDER.includes(r.audienceType));
  return [...ordered, ...extra];
}

const CAMPAIGN_TYPE_ORDER = [
  'Search',
  'Performance Max',
  'Display',
  'LinkedIn',
  'Facebook',
];

function getCampaignTypeLabel(adChannel: string | null, adType: string | null): string | null {
  if (adChannel === 'Google Pmax') return 'Performance Max';
  if (adChannel === 'Google' && adType === 'PPC') return 'Search';
  if (adChannel === 'Google' && adType === 'Banner') return 'Display';
  if (adChannel === 'LinkedIn') return 'LinkedIn';
  if (adChannel === 'Facebook') return 'Facebook';
  return null;
}

function buildCampaignTypeRows(current: NsiRow[], previous: NsiRow[]): NsiCampaignTypeRow[] {
  const map = new Map<string, NsiCampaignTypeRow>();

  function apply(rows: NsiRow[], isPrev: boolean) {
    for (const row of rows) {
      const label = getCampaignTypeLabel(row.ad_channel, row.ad_type);
      if (!label) continue;
      const entry = map.get(label) ?? {
        campaignType: label,
        impressions: 0, prevImpressions: 0,
        clicks: 0, prevClicks: 0,
        cost: 0, prevCost: 0,
        conversions: 0, prevConversions: 0,
        sessions: 0, prevSessions: 0,
        engagedSessions: 0, prevEngagedSessions: 0,
        ...emptyConversionTableFields(),
      };
      if (isPrev) {
        entry.prevImpressions     += row.impressions;
        entry.prevClicks          += row.clicks;
        entry.prevCost            += row.cost;
        entry.prevConversions     += row.conversions;
        entry.prevSessions        += row.sessions;
        entry.prevEngagedSessions += row.engaged_sessions;
      } else {
        entry.impressions     += row.impressions;
        entry.clicks          += row.clicks;
        entry.cost            += row.cost;
        entry.conversions     += row.conversions;
        entry.sessions        += row.sessions;
        entry.engagedSessions += row.engaged_sessions;
      }
      applyConversionTableFields(entry, row, isPrev);
      map.set(label, entry);
    }
  }

  apply(current, false);
  apply(previous, true);

  return CAMPAIGN_TYPE_ORDER
    .map((t) => map.get(t))
    .filter((r): r is NsiCampaignTypeRow => r !== undefined);
}

function buildSubCampaignRows(current: NsiRow[], previous: NsiRow[]): NsiSubCampaignRow[] {
  const map = new Map<string, NsiSubCampaignRow>();

  function apply(rows: NsiRow[], isPrev: boolean) {
    for (const row of rows) {
      const key = row.sub_campaign && row.sub_campaign !== PLACEHOLDER ? row.sub_campaign : null;
      if (!key) continue;
      const entry = map.get(key) ?? {
        subCampaign: key,
        impressions: 0, prevImpressions: 0,
        clicks: 0, prevClicks: 0,
        cost: 0, prevCost: 0,
        conversions: 0, prevConversions: 0,
        sessions: 0, prevSessions: 0,
        engagedSessions: 0, prevEngagedSessions: 0,
        ...emptyConversionTableFields(),
      };
      if (isPrev) {
        entry.prevImpressions    += row.impressions;
        entry.prevClicks         += row.clicks;
        entry.prevCost           += row.cost;
        entry.prevConversions    += row.conversions;
        entry.prevSessions       += row.sessions;
        entry.prevEngagedSessions += row.engaged_sessions;
      } else {
        entry.impressions    += row.impressions;
        entry.clicks         += row.clicks;
        entry.cost           += row.cost;
        entry.conversions    += row.conversions;
        entry.sessions       += row.sessions;
        entry.engagedSessions += row.engaged_sessions;
      }
      applyConversionTableFields(entry, row, isPrev);
      map.set(key, entry);
    }
  }

  apply(current, false);
  apply(previous, true);

  // Funded subcampaigns only for the selected period. Filter after aggregation
  // so GA4-only rows still enrich funded campaigns and comparisons stay intact.
  return Array.from(map.values())
    .filter((row) => row.cost > 0)
    .sort((a, b) => b.cost - a.cost);
}

function buildCampaignRows(rows: NsiRow[]): NsiCampaignRow[] {
  const map = new Map<string, NsiCampaignRow>();
  for (const row of rows) {
    // Merge on the tag-stripped name so a campaign's ad-platform spend row
    // (e.g. "NEL-END-360 | DISPLAY [AWARENESS]") and its GA4 session row for
    // the same campaign (untagged, since GA4 tracks by UTM, not campaign
    // rename) land in one line instead of splitting into two.
    const key = `${campaignMergeKey(row.campaign_name)}||${row.ad_channel ?? ''}`;
    const entry = map.get(key) ?? {
      campaign: row.campaign_name,
      channel: row.ad_channel ?? 'Unknown',
      torpedo: row.torpedo ?? '',
      impressions: 0, clicks: 0, cost: 0, conversions: 0,
      sessions: 0, engagedSessions: 0,
    };
    // Prefer the tagged name for display — it reflects the current, authoritative
    // campaign name on the ad platform.
    if (isNsiAwarenessCampaign(row.campaign_name)) entry.campaign = row.campaign_name;
    entry.impressions += row.impressions;
    entry.clicks += row.clicks;
    entry.cost += row.cost;
    entry.conversions += row.conversions;
    entry.sessions += row.sessions;
    entry.engagedSessions += row.engaged_sessions;
    map.set(key, entry);
  }
  return Array.from(map.values()).sort((a, b) => b.cost - a.cost).slice(0, 30);
}

export type NsiMonthlyReadout = {
  id: string;
  generatedAt: string;
  monthStart: string;
  monthEnd: string;
  overallStory: string;
  channelInsights: Record<string, string>;
  subCampaignInsights: Record<string, string>;
  accomplishments: string[];
  focusNextMonth: string[];
  executionContext: string[];
};

function parseNsiJsonArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) return parsed.map(String);
      return v ? [v] : [];
    } catch {
      return v ? [v] : [];
    }
  }
  return [];
}

function parseNsiStringRecord(v: unknown): Record<string, string> {
  if (!v) return {};
  if (typeof v === 'string') {
    try {
      return parseNsiStringRecord(JSON.parse(v));
    } catch {
      return {};
    }
  }
  if (Array.isArray(v)) {
    return Object.fromEntries(
      v
        .map((item) => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
          const record = item as Record<string, unknown>;
          const key = record.name ?? record.key ?? record.title ?? record.subCampaign ?? record.sub_campaign;
          const value = record.note ?? record.summary ?? record.insight ?? record.text ?? record.value;
          if (typeof key !== 'string' || typeof value !== 'string') return null;
          return [key, value] as const;
        })
        .filter((entry): entry is readonly [string, string] => Boolean(entry && entry[0].trim() && entry[1].trim()))
    );
  }
  if (typeof v !== 'object') return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>)
      .map(([key, value]) => [key, typeof value === 'string' ? value : String(value ?? '')] as const)
      .filter(([key, value]) => key.trim() && value.trim())
  );
}

export type NsiWeeklyReadout = {
  id: string;
  generatedAt: string;
  periodStart: string;
  periodEnd: string;
  overallStory: string;
  channelInsights: Record<string, string>;
  subCampaignInsights: Record<string, string>;
  accomplishments: string[];
  focusNextWeek: string[];
  executionContext: string[];
};

export async function fetchNsiWeeklyReadout(): Promise<NsiWeeklyReadout | null> {
  const supabase = createSpartacoSupabaseClient();
  const { data } = await supabase
    .from('nsi_weekly_readout')
    .select('id,created_at,period_start,period_end,overall_story,channel_insights,sub_campaign_insights,accomplishments,focus_next_week,execution_context')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;
  const row = data as unknown as {
    id: string; created_at: string; period_start: string; period_end: string;
    overall_story: unknown; channel_insights: unknown; sub_campaign_insights: unknown;
    accomplishments: unknown; focus_next_week: unknown; execution_context: unknown;
  };
  return {
    id: row.id,
    generatedAt: row.created_at,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    overallStory: typeof row.overall_story === 'string' ? row.overall_story : '',
    channelInsights: parseNsiStringRecord(row.channel_insights),
    subCampaignInsights: parseNsiStringRecord(row.sub_campaign_insights),
    accomplishments: parseNsiJsonArray(row.accomplishments),
    focusNextWeek: parseNsiJsonArray(row.focus_next_week),
    executionContext: parseNsiJsonArray(row.execution_context),
  };
}

export async function fetchNsiMonthlyReadout(params?: { start: string; end: string }): Promise<NsiMonthlyReadout | null> {
  const supabase = createSpartacoSupabaseClient();

  let query = supabase
    .from('nsi_monthly_readout')
    .select('id,created_at,month_start,month_end,overall_story,channel_insights,sub_campaign_insights,accomplishments,focus_next_month,execution_context')
    .order('created_at', { ascending: false });

  if (params) {
    query = query.eq('month_start', params.start).eq('month_end', params.end);
  }

  const { data } = await query.limit(1).maybeSingle();

  if (!data) return null;
  const row = data as unknown as {
    id: string; created_at: string; month_start: string; month_end: string;
    overall_story: unknown; channel_insights: unknown; sub_campaign_insights: unknown;
    accomplishments: unknown; focus_next_month: unknown; execution_context: unknown;
  };
  return {
    id: row.id,
    generatedAt: row.created_at,
    monthStart: row.month_start,
    monthEnd: row.month_end,
    overallStory: typeof row.overall_story === 'string' ? row.overall_story : '',
    channelInsights: parseNsiStringRecord(row.channel_insights),
    subCampaignInsights: parseNsiStringRecord(row.sub_campaign_insights),
    accomplishments: parseNsiJsonArray(row.accomplishments),
    focusNextMonth: parseNsiJsonArray(row.focus_next_month),
    executionContext: parseNsiJsonArray(row.execution_context),
  };
}

export async function fetchNsiPerformanceNote(): Promise<NsiPerformanceNote | null> {
  const supabase = createSpartacoSupabaseClient();
  const { data } = await supabase
    .from('nsi_performance_notes')
    .select('id, period_label, overall, sub_campaign_notes, updated_at')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;
  const row = data as unknown as {
    id: string; period_label: string; overall: string;
    sub_campaign_notes: NsiSubCampaignNote[]; updated_at: string;
  };
  return {
    id: row.id,
    periodLabel: row.period_label,
    overall: row.overall,
    subCampaignNotes: row.sub_campaign_notes ?? [],
    updatedAt: row.updated_at,
  };
}

export async function fetchNsiDashboardData(params: NsiFilterParams): Promise<NsiDashboardData> {
  const supabase = createSpartacoSupabaseClient();
  const SELECT = 'date,campaign_name,ad_channel,ad_type,type,torpedo,sub_campaign,impressions,clicks,cost,conversions,hubspot_conversions,sessions,engaged_sessions,total_users';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function applyFilters(q: any): any {
    // Campaign type is more specific — if set, it dictates ad_channel/ad_type conditions.
    // Otherwise fall back to the broader channel filter.
    if (params.campaignType !== 'all') {
      switch (params.campaignType) {
        case 'Search':         q = q.eq('ad_channel', 'Google').eq('ad_type', 'PPC'); break;
        case 'Performance Max': q = q.eq('ad_channel', 'Google Pmax'); break;
        case 'Display':        q = q.eq('ad_channel', 'Google').eq('ad_type', 'Banner'); break;
        case 'LinkedIn':       q = q.eq('ad_channel', 'LinkedIn'); break;
        case 'Facebook':       q = q.eq('ad_channel', 'Facebook'); break;
      }
    } else if (params.channel === 'Google') {
      q = q.in('ad_channel', ['Google', 'Google Pmax']);
    } else if (params.channel !== 'all') {
      q = q.eq('ad_channel', params.channel);
    }
    if (params.campaign !== 'all') q = q.eq('sub_campaign', params.campaign);
    if (params.torpedo !== 'all') q = q.eq('torpedo', params.torpedo);
    return q;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const asAny = (v: unknown) => v as any;

  const [current, previous, torpedoOptionRows, subCampaignOptionRows, adChannelOptionRows, performanceNote] = await Promise.all([
    fetchPaged<NsiRow>(async (from, to) =>
      applyFilters(
        supabase
          .from('nsi_master_campaign_daily')
          .select(SELECT)
          .gte('date', params.start)
          .lte('date', params.end)
          .order('date', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
      )
    ),
    fetchPaged<NsiRow>(async (from, to) =>
      applyFilters(
        supabase
          .from('nsi_master_campaign_daily')
          .select(SELECT)
          .gte('date', params.compStart)
          .lte('date', params.compEnd)
          .order('date', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
      )
    ),
    // Options queries: date range + cost > 0 only — no other filters applied so
    // dropdowns always reflect what has spend in the selected period.
    fetchPaged<{ torpedo: string }>(async (from, to) => asAny(await
      supabase
        .from('nsi_master_campaign_daily')
        .select('torpedo')
        .gte('date', params.start)
        .lte('date', params.end)
        .gt('cost', 0)
        .not('torpedo', 'is', null)
        .neq('torpedo', PLACEHOLDER)
        .range(from, to)
    )),
    fetchPaged<{ sub_campaign: string }>(async (from, to) => asAny(await
      supabase
        .from('nsi_master_campaign_daily')
        .select('sub_campaign')
        .gte('date', params.start)
        .lte('date', params.end)
        .gt('cost', 0)
        .not('sub_campaign', 'is', null)
        .neq('sub_campaign', PLACEHOLDER)
        .range(from, to)
    )),
    fetchPaged<{ ad_channel: string; ad_type: string }>(async (from, to) => asAny(await
      supabase
        .from('nsi_master_campaign_daily')
        .select('ad_channel,ad_type')
        .gte('date', params.start)
        .lte('date', params.end)
        .gt('cost', 0)
        .not('ad_channel', 'is', null)
        .range(from, to)
    )),
    fetchNsiPerformanceNote(),
  ]);

  const normalizedCurrent = applySubmittalCutoff(normalize(current));
  const normalizedPrevious = applySubmittalCutoff(normalize(previous));

  // Computed across both periods so a campaign tagged [Awareness] in the current
  // period still correctly buckets its GA4/sub_campaign siblings in the
  // comparison period too.
  const awarenessSubCampaigns = computeAwarenessSubCampaigns([...normalizedCurrent, ...normalizedPrevious]);

  function applyObjective(rows: NsiRow[]): NsiRow[] {
    if (params.objective === 'all') return rows;
    return rows.filter((r) => isNsiAwarenessRow(r, awarenessSubCampaigns) === (params.objective === 'awareness'));
  }

  const curr = applyObjective(normalizedCurrent);
  const prev = applyObjective(normalizedPrevious);

  const torpedoes = [
    ...new Set(torpedoOptionRows.map((r) => r.torpedo).filter((v) => Boolean(v) && v !== PLACEHOLDER)),
  ].sort();

  const campaigns = [
    ...new Set(subCampaignOptionRows.map((r) => r.sub_campaign).filter((v) => Boolean(v) && v !== PLACEHOLDER)),
  ].sort();

  const activeCampaignTypeSet = new Set(
    adChannelOptionRows
      .map((r) => getCampaignTypeLabel(r.ad_channel, r.ad_type))
      .filter((label): label is string => label !== null)
  );
  const campaignTypes = ['Search', 'Performance Max', 'Display', 'LinkedIn', 'Facebook']
    .filter((t) => activeCampaignTypeSet.has(t));

  const rawActiveChannels = new Set(
    adChannelOptionRows.map((r) => (r.ad_channel === 'Google Pmax' ? 'Google' : r.ad_channel)).filter(Boolean)
  );
  const channels = ['Google', 'LinkedIn', 'Facebook'].filter((ch) => rawActiveChannels.has(ch));

  const submittalDataWarning =
    params.start < SUBMITTAL_TRACKING_START || params.compStart < SUBMITTAL_TRACKING_START;
  const contractorComparisonWarning =
    params.start < CONTRACTOR_CAMPAIGN_START || params.compStart < CONTRACTOR_CAMPAIGN_START;

  return {
    filterParams: params,
    channels,
    campaignTypes,
    torpedoes,
    campaigns,
    summary: summarize(curr),
    prevSummary: summarize(prev),
    conversionBreakout: buildNsiConversionBreakout(curr),
    prevConversionBreakout: buildNsiConversionBreakout(prev),
    timeSeries: buildTimeSeries(curr, params.start, params.end),
    channelRows: buildChannelRows(curr, prev),
    audienceTypeRows: buildAudienceTypeRows(curr, prev, contractorComparisonWarning),
    campaignTypeRows: buildCampaignTypeRows(curr, prev),
    subCampaignRows: buildSubCampaignRows(curr, prev),
    campaignRows: buildCampaignRows(curr),
    submittalDataWarning,
    contractorComparisonWarning,
    performanceNote,
  };
}
