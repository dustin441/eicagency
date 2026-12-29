import { pageMetrics, validateGscPageSnapshot, type GscPageMetricsSnapshot } from '@/lib/spartaco-gsc-page-snapshot';
import { filterGa4ExcludedRows, validateGa4ExcludedRows, type Ga4ExcludedRow } from '@/lib/spartaco-ga4-row-exclusions';
import { collectSpartacoRows } from '@/lib/spartaco-paged-rows';
import { getPrivateSpartacoWrapups } from './spartaco-private-wrapups';
import { unstable_cache } from 'next/cache';
import { fetchSpartacoProductData, type ProductChannelSourceAvailability, type ProductPerformanceRow, type ProductTimeSeriesPoint, type TimeSeriesGrain, type TrafficBreakdownRow } from './spartaco-product-analytics';
import { deriveSpartacoCampaignType, fetchSpartacoMetaAds, type SpartacoFilterParams, type SpartacoMetaAd } from './spartaco-analytics';
import { createSpartacoSupabaseClient } from '@/lib/spartaco-supabase-server';

export type WrapupPeriodKey = 'before' | 'during' | 'after';

export type SpartacoWrapupConfig = {
  slug: string;
  brand: string;
  product: string;
  parentProduct: string;
  campaignGroupName: string;
  campaignNames: string[];
  sourceMediumPagePaths: string[];
  /** Private, exact native-snapshot stale-row exclusions; never mutate warehouse data. */
  ga4ExcludedRows?: Ga4ExcludedRow[];
  sourceMediumScopedPageRules?: {
    /**
     * GA4 page_path to include only when the optional source/medium/channel
     * constraints below also match. This is used for query-filtered category
     * pages where GA4 stores only the base path, e.g.
     * /products?_product_categories=long-handle-tools is stored as /products.
     */
    pagePath: string;
    sources?: string[];
    mediums?: string[];
    channelGroups?: string[];
    start?: string;
    end?: string;
    label?: string;
  }[];
  campaignStart: string;
  campaignEnd: string;
  beforeStart: string;
  beforeEnd: string;
  afterStart: string;
  afterEnd: string;
  status: 'Ready for Review' | 'Draft';
  executiveSummary: string;
  canClaim: string[];
  cannotClaim: string[];
  recommendations: string[];
  caveats: string[];
  emailSearchTerms?: string[];

  /** Exact Monday-product labels used to keep campaign social from inheriting a broad parent bucket. */
  socialProductNames?: string[];
  /** Verified post IDs override product labels; [] deliberately means no verified social posts. */
  socialPostIds?: string[];
  /** Reviewed UTC publication dates, only for explicitly selected social post IDs. */
  socialPostDates?: Record<string, string>;
  /** Exact canonical URLs used to keep campaign GSC metrics from inheriting a broad parent-product bucket. */
  gscPageUrls?: string[];
  /** Final native page/day observations, separate from query-visible keyword counts. */
  gscPageMetricsSnapshot?: GscPageMetricsSnapshot;
  /**
   * Optional ad-level filters for split reports where the warehouse campaign row
   * contains multiple creative/audience variants under the same campaign name.
   * When paidMetricsSource is meta_ad_filter, paid metrics are rolled up from
   * jameson_meta_ads instead of the campaign-level spartaco_master_products row.
   */
  paidMetricsSource?: 'campaign' | 'meta_ad_filter' | 'campaign_with_meta_ads';
  /** Use all paid spend for blended purchase revenue across Sales and Lead flights. */
  paidRevenueSpendScope?: 'all_paid';
  /** Include verified purchase/revenue actions that occurred on Lead-typed campaign rows. */
  includeLeadCampaignPurchases?: boolean;
  /** Opt in only after native action-level proof that Sales-row conversions are leads. */
  includeSalesCampaignLeads?: boolean;
  /** Verified report-wide Meta capture destination; omitted preserves legacy classification. */
  /** Report-only action labels; source classifications and counts remain unchanged. */
  paidConversionType?: 'checkout';
  metaLeadCaptureType?: 'website' | 'instant_form';
  metaAdNameIncludes?: string[];
  metaAdsetNameIncludes?: string[];
};

export type WrapupPeriod = {
  key: WrapupPeriodKey;
  label: string;
  start: string;
  end: string;
  summary: ProductPerformanceRow;
  salesSpend: number;
  sourceAvailability: ProductChannelSourceAvailability;
};

export type LeadCaptureBreakdownRow = {
  key: 'facebook_lead_ads' | 'meta_website_conversions' | 'onsite_google_ads' | 'other_paid';
  label: string;
  description: string;
  impressions: number;
  clicks: number;
  cost: number;
  leads: number;
  cpl: number | null;
  campaigns: string[];
};

export type SpartacoProductWrapup = {
  config: SpartacoWrapupConfig;
  periods: WrapupPeriod[];
  fullWindowTimeSeries: ProductTimeSeriesPoint[];
  fullWindowTimeSeriesGrain: TimeSeriesGrain;
  sourceMediumRows: TrafficBreakdownRow[];
  emailDetails: {
    id: number;
    emailId: string | null;
    date: string;
    name: string;
    subjectLine: string;
    totalSent: number;
    opens: number;
    clicks: number;
    openRate: number;
    clickRate: number;
    relevance: 'Product-specific' | 'Related Ronin context';
  }[];
  metaAds: SpartacoMetaAd[];
  outcomeAttribution: {
    totalTrackedLeads: number;
    paidTrackedLeads: number;
    nonPaidTrackedLeads: number | null;
    totalOnlineSales: number;
    paidAttributedSales: number;
    totalSessions: number;
    paidSessions: number;
    haloSessions: number;
    totalEngagedSessions: number;
    paidEngagedSessions: number;
    haloEngagedSessions: number;
  };
  emailBenchmark: {
    productSent: number;
    productOpenRate: number;
    productClickRate: number;
    productClicks: number;
    comparableProducts: number;
    avgOpenRate: number;
    avgClickRate: number;
  };
  paidOverview: {
    impressions: number;
    clicks: number;
    ctr: number;
    cost: number;
    cpc: number;
    leads: number;
    cpl: number;
    revenue: number;
    purchases: number;
    roas: number;
    benchmarkCpl: number | null;
    benchmarkProducts: number;
    cplDelta: number | null;
    cplRank: number | null;
    /**
     * Whether a real Lead / Sales event actually occurred in this window (leads > 0,
     * purchases/revenue > 0) — not whether a campaign of that type is configured. An event
     * keeps its meaning regardless of which campaign it fired on (Sep 2026 Conversion Review,
     * section 1), so the moment one shows up it's shown; a genuine zero reads "Not applicable"
     * instead of a misleading $0.
     */
    hasLeadCampaign: boolean;
    hasSalesCampaign: boolean;
  };
  leadCaptureBreakdown: LeadCaptureBreakdownRow[];
  gscLift: {
    duringVsBeforeImpressions: number | null;
    afterVsDuringImpressions: number | null;
    duringVsBeforeClicks: number | null;
    afterVsDuringClicks: number | null;
    duringVsBeforeKeywords: number | null;
    afterVsDuringKeywords: number | null;
  };
};

const BASE_PARAMS: Omit<SpartacoFilterParams, 'start' | 'end' | 'compStart' | 'compEnd'> = {
  channel: 'all',
  brand: 'Ronin',
  campaign: 'all',
  focus: 'all',
  product: 'Material Lifting',
  channelGroup: 'all',
  sourceMedium: 'all',
  // Wrap-ups pull their own product-level totals unfiltered by type here — the Lead/Sales
  // split is applied downstream in summarizeCampaignAdRows/buildPaidOverview instead, since
  // a wrap-up's campaignNames list can legitimately span both a Lead and a Sales campaign
  // for the same product launch.
  productType: 'ALL',
};

export const SPARTACO_WRAPUPS: SpartacoWrapupConfig[] = [
  {
    slug: 'ronin-material-lifting-2026-04-23',
    brand: 'Ronin',
    product: 'Material Lifting',
    parentProduct: 'Material Lifting',
    campaignGroupName: 'Ronin Material Lifting — Apr/May 2026',
    campaignNames: [
      '[LEAD] 4-20: Ronin-Material Lifting',
      '[SALES] 4-20: Ronin-Material Lifting',
    ],
    sourceMediumPagePaths: [
      '/lp/ronin-tl-power-ascender-material-handling',
    ],
    campaignStart: '2026-04-23',
    campaignEnd: '2026-05-22',
    beforeStart: '2026-03-26',
    beforeEnd: '2026-04-22',
    afterStart: '2026-05-23',
    afterEnd: '2026-06-19',
    status: 'Ready for Review',
    executiveSummary:
      'The Ronin Material Lifting campaign clearly increased measurable landing-page activity while marketing was live. The campaign generated 215K+ paid impressions, 5.3K+ paid clicks, 138 tracked conversions/leads, 3.3K+ campaign landing-page GA4 sessions, 1.3K+ engaged sessions, and one product-specific Act-On email with 15K+ sends and a 9% click rate during the campaign window. This wrap-up is intentionally limited to the digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, GSC, and online sales. The story is before/during/after marketing impact on campaign landing-page attention, traffic, engagement, leads, and online sales — not offline/distributor sales.',
    canClaim: [
      'Paid media created a clear measurable awareness and traffic lift while the campaign was live.',
      'Campaign landing-page sessions and engaged sessions increased during the campaign period.',
      'Tracked leads/conversions occurred while media was active.',
      'Act-On email added a measurable owned-channel touchpoint for the product campaign.',
      'Campaign landing-page traffic dropped back down after the campaign ended, which supports the “marketing on = more activity” story.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Offline sales causation; this report only includes the digital sources currently available.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as before/during/after marketing impact: more eyeballs, more traffic, more engaged sessions, tracked leads, and online sales where available.',
      'For future product campaigns, keep campaign, email, social, and landing-page naming consistent so product attribution stays automatic.',
      'If Act-On creative links or email HTML become available later, add direct preview links; for now, show subject-line context plus performance by email.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
      'Act-On and social attribution require consistent product naming/tagging; missing attributed rows should be treated as a data-coverage caveat, not proof that those channels did nothing.',
    ],
  },
  {
    slug: 'huskie-new-cutting-tools-2026-01-07',
    brand: 'Huskie',
    product: 'New Cutting Tools',
    parentProduct: 'New Cutting Tools',
    campaignGroupName: 'Huskie New Cutting Tools — Jan/Feb 2026',
    campaignNames: [
      '[LEAD] 01-26: Huskie New Cutting Tools',
      '[LEAD] P.Max | 01-26: Huskie New Cutting Tools',
    ],
    sourceMediumPagePaths: [
      '/lp/new-cutting-tools',
    ],
    campaignStart: '2026-01-27',
    campaignEnd: '2026-02-20',
    beforeStart: '2025-12-30',
    beforeEnd: '2026-01-26',
    afterStart: '2026-02-21',
    afterEnd: '2026-03-20',
    status: 'Draft',
    executiveSummary:
      'The Huskie New Cutting Tools campaign increased measurable digital demand for the campaign landing page and product-specific lead activity while marketing was live. The campaign generated 320K+ paid impressions, 5.6K+ paid clicks, 541 tracked leads/conversions, 412 campaign landing-page GA4 sessions, 260 engaged sessions, and one product-specific Act-On email with 6K+ sends during the campaign window. This wrap-up is intentionally limited to the digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, GSC, social, and online sales. The story is marketing-driven awareness, traffic, engagement, and lead activity — not offline/distributor sales.',
    canClaim: [
      'Paid media increased measurable reach, clicks, and tracked lead activity for the campaign.',
      'Campaign landing-page sessions and engaged sessions increased during the campaign period versus the post-campaign window.',
      'The campaign generated product-specific tracked leads/conversions while media was active.',
      'Act-On email added a measurable owned-channel touchpoint for the product campaign.',
      'Paid activity and tracked leads dropped materially after the campaign window, which supports the “marketing on = more activity” story.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Offline sales causation; this report only includes the digital sources currently available.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as a scaled demand-generation campaign: paid reach, clicks, tracked leads, landing-page engagement, and email support.',
      'For future Huskie launches, keep Monday item names, ad campaign names, email names, and landing-page URLs aligned so product attribution stays automatic.',
      'Continue breaking out Monday-aligned product launches from broader product categories when the campaign has its own dedicated landing page and creative set.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'The campaign had some related cutting/crimp activity before the confirmed Monday window, so the story is lift/scale versus an existing baseline rather than starting from zero.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['New Cutting Tools', 'new cutting tool', 'new cutters'],
  },
  {
    slug: 'tiiger-long-handled-tools-2026-02-10',
    brand: 'Tiiger',
    product: 'Long Handled Tools',
    parentProduct: 'Long Handled Tools',
    campaignGroupName: 'Tiiger Long Handled Tools — Feb/Mar 2026',
    campaignNames: [
      '[LEAD] P.Max | 02-09: Tiiger Long Handled Tools',
    ],
    sourceMediumPagePaths: [
      '/tiiger-long-handle-tools',
      '/promotion/tiiger-long-handle-tools',
      '/product-category/tiiger-utility-products/long-handle-tools',
    ],
    sourceMediumScopedPageRules: [
      {
        pagePath: '/products',
        sources: ['google'],
        mediums: ['cpc'],
        channelGroups: ['Cross-network'],
        start: '2026-02-10',
        end: '2026-03-13',
        label: '/products/?_product_categories=long-handle-tools',
      },
    ],
    campaignStart: '2026-02-10',
    campaignEnd: '2026-03-13',
    beforeStart: '2026-01-13',
    beforeEnd: '2026-02-09',
    afterStart: '2026-03-14',
    afterEnd: '2026-04-10',
    status: 'Draft',
    executiveSummary:
      'The Tiiger Long Handled Tools campaign generated measurable paid reach, clicks, tracked leads, and Act-On email engagement while marketing was live. The campaign produced 87K+ paid impressions, 1.0K+ paid clicks, 12 tracked leads/conversions, 452 scoped campaign landing-page GA4 sessions, 296 engaged sessions, and one product-specific Act-On email with 2.1K+ sends and 201 clicks during the campaign window. This wrap-up is intentionally limited to the digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, social, and online sales. The strongest story is lead and email activity; landing-page traffic is now scoped to include the Google PMax long-handle category URL that GA4 stores as /products.',
    canClaim: [
      'Paid media created measurable awareness, traffic, and tracked lead activity while the campaign was live.',
      'The campaign generated product-specific tracked leads/conversions during the media flight.',
      'Act-On email added a strong owned-channel touchpoint with a high click volume relative to sends.',
      'Campaign landing-page engagement was present across the dedicated Tiiger pages and the Google PMax long-handle category URL.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'A large landing-page traffic lift from the dedicated Tiiger pages alone; the Google Ads landing page was the /products category-filter URL for long-handle tools, which GA4 stores under /products.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as a focused lead/email campaign with scoped landing-page traffic that includes the Google PMax long-handle category URL.',
      'For the next Tiiger run, tighten landing-page and campaign naming so all ads, emails, and site paths roll into the same Long Handled Tools product bucket automatically.',
      'Ask Bob to validate lead quality and any distributor/offline demand, because digital lead volume alone cannot prove sales impact.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Some Tiiger Long Handled Tools source rows arrived under mixed labels, so this update normalizes the Tiiger-specific Long Handled Tools breakout for the wrap-up and Product Performance filters.',
      'The Google Ads final URL was /products/?_product_categories=long-handle-tools, but GA4 page_path stores it as /products. To avoid counting every products-page visit or unrelated pre-campaign PMax traffic, this wrap-up includes /products only for google / cpc / Cross-network rows during the confirmed campaign window.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Tiiger Long Handled Tools', 'Tiiger Long Handle Tools', 'Long Handled Tools'],
  },
  {
    slug: 'tiiger-utility-pole-maintenance-2026-04-21',
    brand: 'Tiiger',
    product: 'Pole Maintenance',
    parentProduct: 'Pole Maintenance',
    campaignGroupName: 'Tiiger Utility Pole Maintenance — Apr/May 2026',
    campaignNames: [
      '[LEAD] Tiiger | 4-20: Utility Pole Maintenance',
      '[LEAD] Tiiger | P.Max | 4-20: Utility Pole Maintenance',
    ],
    sourceMediumPagePaths: [
      '/lp/tiiger-pole-maintenance',
    ],
    campaignStart: '2026-04-21',
    campaignEnd: '2026-05-21',
    beforeStart: '2026-03-24',
    beforeEnd: '2026-04-20',
    afterStart: '2026-05-22',
    afterEnd: '2026-06-18',
    status: 'Draft',
    executiveSummary:
      'The Tiiger Utility Pole Maintenance campaign created a clear digital lift while marketing was live and marks the shift from relying mainly on Meta instant-form lead ads to driving Meta traffic to a more campaign-specific landing page. The campaign generated 275K+ paid impressions, 3.4K+ paid clicks, 34 tracked website leads/conversions, 1.9K campaign landing-page GA4 sessions, 499 engaged sessions, and one product-specific Act-On email with 7.5K sends and 105 clicks during the campaign window. This wrap-up is intentionally limited to digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, social, and online sales. The strongest story is paid reach, landing-page traffic lift, and tracked website lead capture.',
    canClaim: [
      'Paid media created a large measurable awareness and traffic lift while the campaign was live.',
      'The campaign generated product-specific tracked website leads/conversions across Meta website-conversion traffic and Google PMax.',
      'Campaign landing-page sessions increased sharply during the campaign period versus before and after windows, supporting the move to a campaign-specific landing page.',
      'Act-On email added a supporting owned-channel touchpoint for Utility Pole Maintenance.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Lead quality or closed-won sales impact without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as the transition point from Meta lead-form dependence to website conversion traffic: Meta drove people to the campaign landing page, Google added on-site intent, and the landing page saw a clear campaign-period lift.',
      'For the next Tiiger run, keep the dedicated/campaign-specific landing page, UTMs, campaign names, and product taxonomy aligned so source/medium, website conversions, and lead quality are easier to read.',
      'Ask Bob to validate lead quality and any distributor/offline demand, because digital leads alone cannot prove sales impact.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'GA4 source/medium values include some Meta ad-set audience names under Organic Social; the Meta CPL shown here is based on website conversion rows in the ads layer, not native instant-form lead ads. This is an intentional strategy shift for this campaign, not a like-for-like native lead-ad CPL comparison.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Utility Pole Maintenance', 'Pole Maintenance', 'Pole Pullers'],
  },
  {
    slug: 'huskie-battery-tools-sla-725-2026-03-12',
    brand: 'Huskie',
    product: 'Battery Tools: SLA 725',
    parentProduct: 'Battery Tools: SLA 725',
    campaignGroupName: 'Huskie Battery Tools: SLA 725 — Mar/Apr 2026',
    campaignNames: [
      '[LEAD] P.Max | 03-09: Battery Tools-SLA *725',
      '[LEAD] Huskie |  03-09: Battery Tools-SLA *725',
    ],
    sourceMediumPagePaths: [
      '/huskie-sla-725y-campaign',
      '/lp/sla-725y',
    ],
    campaignStart: '2026-03-12',
    campaignEnd: '2026-04-01',
    beforeStart: '2026-02-12',
    beforeEnd: '2026-03-11',
    afterStart: '2026-04-02',
    afterEnd: '2026-04-29',
    status: 'Draft',
    executiveSummary:
      'The Huskie Battery Tools: SLA 725 campaign created a very strong campaign landing-page traffic lift while marketing was live. The campaign generated 278K+ paid impressions, 4.7K+ paid clicks, 57 tracked leads/conversions, 3.0K+ campaign landing-page GA4 sessions, 1.5K+ engaged sessions, and two product-specific Act-On sends totaling 14.8K+ recipients during the campaign window. This wrap-up is intentionally limited to the digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, social, and online sales. The story is marketing-driven awareness, traffic, engagement, and lead activity — not offline/distributor sales.',
    canClaim: [
      'Paid media created a large measurable awareness and traffic lift while the campaign was live.',
      'Campaign landing-page sessions and engaged sessions increased sharply during the campaign period versus the before and after windows.',
      'The campaign generated product-specific tracked leads/conversions while media was active.',
      'Act-On email added measurable owned-channel support through product-specific SLA 725 sends.',
      'Campaign landing-page traffic dropped materially after the campaign ended, which supports the “marketing on = more activity” story.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Offline sales causation; this report only includes the digital sources currently available.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as a high-activity lead-generation campaign: paid reach, site traffic, engaged sessions, tracked leads, and email support.',
      'Separate Meta lead forms from Google/PMax website activity because Meta drove most lead volume while Google/PMax helps show higher-intent site visits.',
      'For future Huskie launches, keep the campaign name, landing-page URL, Act-On email name, and Monday product label aligned around SLA 725 so attribution stays automatic.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Paid leads/conversions are platform-reported conversions; quality must be validated downstream in sales/CRM follow-up.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['SLA 725', 'SLA-725', 'SLA 725Y', 'SLA-725Y', 'SLA *725', 'Battery Tools'],
  },
  {
    slug: 'jameson-fishtape-hero-little-buddy-electrical-2026-04-08',
    brand: 'Jameson',
    product: 'Little Buddy',
    parentProduct: 'Fishtape / Little Buddy',
    campaignGroupName: 'Jameson Fishtape: HERO Little Buddy–Electrical — Apr 2026',
    campaignNames: [
      '[LEAD] 4-06: Fishtape: HERO Little Buddy-Electrical',
    ],
    sourceMediumPagePaths: [
      '/lp/fiberglass-fish-tape-wire-puller-telecom',
      '/fish-tapes-fish-rods',
      '/product-category/fish-tapes-fish-rods',
      '/product-category/fish-tapes-fish-rods/little-buddy',
      '/product-category/fish-tapes-fish-rods/little-buddy/little-buddy-accessories',
      '/product-category/fish-tapes-fish-rods/little-buddy/little-buddy-fiberglass-fish-tapes',
      '/product-category/fish-tapes-fish-rods/wee-buddy',
      '/product-category/fish-tapes-fish-rods/wee-buddy/wee-buddy-fiberglass-fish-tapes',
      '/product-category/fish-tapes-fish-rods/wee-buddy/wee-buddy-accessories',
      '/product-category/fish-tapes-fish-rods/glow-rods',
      '/product-category/fish-tapes-fish-rods/glow-rods/glow-fish-rods',
      '/product-category/fish-tapes-fish-rods/glow-rods/glow-fish-rod-accessories',
      '/product-category/fish-tapes-fish-rods/coated-fish-rods',
      '/product-category/fish-tapes-fish-rods/flex-buddy-polymer-fish-tape',
    ],
    campaignStart: '2026-04-08',
    campaignEnd: '2026-04-30',
    beforeStart: '2026-03-11',
    beforeEnd: '2026-04-07',
    afterStart: '2026-05-01',
    afterEnd: '2026-05-28',
    status: 'Draft',
    executiveSummary:
      'The Jameson Fishtape: HERO Little Buddy–Electrical campaign ran as a Meta website-conversion flight from 2026-04-08 through 2026-04-30, with ad data beginning on 2026-04-09. Using the dated Electrical row only, the campaign generated 29.9K paid impressions, 595 paid clicks, 9 tracked conversions, 1 ad-attributed purchase, and $511 in ad-attributed revenue. Scoped Little Buddy/Fish Tape pages moved from 513 pre-period sessions to 581 campaign-period sessions, with GA4 recording 6 purchases and $3.3K revenue on scoped Fish Tape/Little Buddy pages during the run. The campaign was also supported by a three-email Act-On sequence with 18.4K sends and 217 clicks. This wrap-up is intentionally scoped to the dated Electrical row, relevant Little Buddy/Fish Tape pages, Act-On, GA4, and online sales — not the overlapping Telecom PMax/Meta rows, broader Rodder category ecommerce, Fiber Driver activity, or offline/distributor sales.',
    canClaim: [
      'The Electrical flight was Meta-only in the paid campaign rows found for this exact campaign name/window.',
      'Meta should be framed as website conversions, not native lead forms; the ad row contains clicks, tracked conversions, purchases, and revenue.',
      'The campaign had a measurable three-email Act-On sequence supporting the Little Buddy/Fishtape push.',
      'Under the corrected Little Buddy/Fish Tape scope, campaign-period GA4 ecommerce was 6 purchases and $3,341.85 revenue; broader Rodder ecommerce is excluded from core totals.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'That this report captures the overlapping Telecom PMax campaign; Telecom rows are a separate wrap-up and are excluded here.',
      'Offline sales causation; this report only includes the digital sources currently available.',
    ],
    recommendations: [
      'Tell this as a Meta website-conversion campaign supported by the same Little Buddy email sequence, not as a Google/PMax campaign.',
      'Keep the Electrical and Telecom HERO Little Buddy reports separate because the April window overlaps and Telecom has its own Google PMax row.',
      'Preserve strict Little Buddy/Fish Tape scope in the talk track so broader Rodder category purchases do not get pulled into the campaign story.',
      'Ask Bob to validate whether the tracked Meta conversions and online purchases translated into qualified distributor or sales conversations.',
    ],
    caveats: [
      'The user-provided flight window is 2026-04-08 to 2026-04-30; the dated Electrical ad row starts recording spend on 2026-04-09 and continues through 2026-04-30.',
      'The source warehouse also contains [LEAD] Fishtape: HERO Little Buddy-ElectricalTrust, a lower-volume overlapping Meta row; this wrap-up uses only the dated 4-06 Electrical row to avoid double counting.',
      'Overlapping Telecom rows and the Telecom Google PMax campaign are excluded from this Electrical wrap-up; those belong to the separate Little Buddy–Telecom report.',
      'Core GA4 totals exclude broader Rodder, traceable-rodder, and Fiber Driver pages. Those pages showed ecommerce in the broader period query but should not be attributed to this Little Buddy Electrical campaign.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['04-06 Fishtape: HERO Little Buddy', 'Little Buddy - email'],
  },
  {
    slug: 'jameson-fishtape-hero-little-buddy-telecom-2026-03-26',
    brand: 'Jameson',
    product: 'Little Buddy',
    parentProduct: 'Fishtape / Little Buddy',
    campaignGroupName: 'Jameson Fishtape: HERO Little Buddy–Telecom — Mar/Apr 2026',
    campaignNames: [
      '[SALES] Performance Max | 4-06: Fishtape: HERO Little Buddy-Telecom',
      '[LEAD] 4-06: Fishtape: HERO Little Buddy-Telecom',
    ],
    sourceMediumPagePaths: [
      '/lp/fiberglass-fish-tape-wire-puller-telecom',
      '/fish-tapes-fish-rods',
      '/product-category/fish-tapes-fish-rods',
      '/product-category/fish-tapes-fish-rods/little-buddy',
      '/product-category/fish-tapes-fish-rods/little-buddy/little-buddy-accessories',
      '/product-category/fish-tapes-fish-rods/little-buddy/little-buddy-fiberglass-fish-tapes',
      '/product-category/fish-tapes-fish-rods/wee-buddy',
      '/product-category/fish-tapes-fish-rods/wee-buddy/wee-buddy-fiberglass-fish-tapes',
      '/product-category/fish-tapes-fish-rods/wee-buddy/wee-buddy-accessories',
      '/product-category/fish-tapes-fish-rods/glow-rods',
      '/product-category/fish-tapes-fish-rods/glow-rods/glow-fish-rods',
      '/product-category/fish-tapes-fish-rods/glow-rods/glow-fish-rod-accessories',
      '/product-category/fish-tapes-fish-rods/coated-fish-rods',
      '/product-category/fish-tapes-fish-rods/flex-buddy-polymer-fish-tape',
    ],
    sourceMediumScopedPageRules: [
      {
        pagePath: '/where-to-buy',
        sources: ['google'],
        mediums: ['cpc'],
        channelGroups: ['Cross-network'],
        start: '2026-03-26',
        end: '2026-04-30',
        label: 'Google PMax where-to-buy destination',
      },
    ],
    campaignStart: '2026-03-26',
    campaignEnd: '2026-04-30',
    beforeStart: '2026-02-26',
    beforeEnd: '2026-03-25',
    afterStart: '2026-05-01',
    afterEnd: '2026-05-28',
    status: 'Draft',
    executiveSummary:
      'The Jameson Fishtape: HERO Little Buddy–Telecom campaign generated measurable paid reach, traffic, tracked sales/conversions, and email support during the campaign window. The campaign generated 25K+ paid impressions, 818 paid clicks, 121 tracked conversions, 6 ad-attributed purchases, and a three-email Act-On sequence with 18K+ sends. Google PMax delivered most paid click volume and tracked purchases, while Meta appears to have been a light traffic/awareness layer with no tracked native leads. After removing broader Rodder-category pages from the core Little Buddy scope, the 4-week pre-period had 222 sessions, 79 engaged sessions, and no GA4 ecommerce purchases/revenue; campaign-period ecommerce on the scoped Little Buddy/Fish Tape pages was 6 purchases and $3.3K in GA4 revenue. This wrap-up is intentionally scoped to campaign-specific paid rows, the dedicated telecom Little Buddy landing page, relevant Fish Tape/Little Buddy destination pages, Act-On, GA4, and online sales — not broader Rodder category sales or offline/distributor sales.',
    canClaim: [
      'Google PMax generated the majority of paid clicks and tracked conversions/purchases for the campaign.',
      'The campaign included a measurable three-email Act-On sequence supporting the Little Buddy/Fishtape push.',
      'Meta ran as a light traffic/awareness layer rather than a native lead-ad driver; the source rows show clicks/spend but no tracked Meta leads.',
      'The dedicated telecom Little Buddy landing page was the top Google Ads destination by click volume.',
      'Under the corrected Little Buddy/Fish Tape scope, the 4-week pre-period had traffic but no GA4 online purchases/revenue, so broader Rodder category sales should be treated as context only, not Little Buddy performance.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Offline sales causation; this report only includes the digital sources currently available.',
      'That every Google PMax expanded click was product-relevant; Google sent some traffic to unrelated site pages that are documented but excluded from the core session scope.',
    ],
    recommendations: [
      'Use this page as the first-pass presentation source, then QA whether the PMax URL expansion should have been constrained more tightly for future Little Buddy campaigns.',
      'Tell the story as a Google-led sales/conversion campaign supported by a three-email Act-On sequence and light Meta awareness traffic.',
      'For future PMax campaigns, keep final URL expansion and asset-group URL rules tightly aligned with the product family to avoid unrelated Tree Tools/product-page traffic.',
      'Continue keeping Monday item naming, ad campaign naming, and landing-page URLs aligned so product attribution can stay deterministic.',
    ],
    caveats: [
      'Google Ads landing-page QA found the PMax campaign sent clicks to a wide set of expanded URLs, including broader Rodder, unrelated Tree Tools, and general product pages; this corrected wrap-up excludes broader Rodder and clearly unrelated expansion pages from core Little Buddy/Fish Tape GA4 session totals.',
      'The corrected Little Buddy/Fish Tape pre-period had 222 sessions, 79 engaged sessions, 0 GA4 online purchases, and $0 GA4 revenue. The previously observed 25 purchases / $15,577.16 came from broader Rodder category pages and should not be attributed to this Little Buddy product wrap-up.',
      'Campaign-period GA4 ecommerce on the scoped Little Buddy/Fish Tape pages was 6 purchases and $3,341.85 revenue, all appearing under google / organic in GA4 source-medium reporting; separately, the campaign ad rows report 6 ad-attributed purchases and $5,701.49 ad-attributed revenue.',
      'The top Google destination was /lp/fiberglass-fish-tape-wire-puller-telecom, but URL expansion also sent smaller click volumes to Fish Tape, Rodder, traceable-rodder, homepage, where-to-buy, products, and unrelated pages.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Fishtape: HERO Little Buddy', 'Little Buddy - email'],
  },
  {
    slug: 'jameson-rodders-select-your-rodder-2026-02-25',
    brand: 'Jameson',
    product: 'Rodders',
    parentProduct: 'Rodders',
    campaignGroupName: 'Jameson Rodders — Select Your Rodder — Feb/Mar 2026',
    campaignNames: [
      '[LEAD] 02-23: Jameson Rodders - Select Your Rodder',
      '[LEAD] Performance Max | Conduit Rodders',
    ],
    sourceMediumPagePaths: [
      '/duct-rodders',
      '/duct-rodders/selection-tool',
      '/duct-rodders/duct-rodder-selection-guide',
      '/duct-rodders/duct-hunter-selection-guide',
      '/lp/selector-tool-intro',
    ],
    sourceMediumScopedPageRules: [
      {
        pagePath: '/where-to-buy',
        sources: ['google'],
        mediums: ['cpc', 'pmax'],
        channelGroups: ['Cross-network', 'Paid Search'],
        start: '2026-02-25',
        end: '2026-03-20',
      },
      {
        pagePath: '/fish-tapes-fish-rods',
        sources: ['google'],
        mediums: ['cpc', 'pmax'],
        channelGroups: ['Cross-network', 'Paid Search'],
        start: '2026-02-25',
        end: '2026-03-20',
      },
      {
        pagePath: '/cable-reel-handling',
        sources: ['google'],
        mediums: ['cpc', 'pmax'],
        channelGroups: ['Cross-network', 'Paid Search'],
        start: '2026-02-25',
        end: '2026-03-20',
      },
      {
        pagePath: '/products',
        sources: ['google'],
        mediums: ['cpc', 'pmax'],
        channelGroups: ['Cross-network', 'Paid Search'],
        start: '2026-02-25',
        end: '2026-03-20',
      },
      {
        pagePath: '/fiber-installation',
        sources: ['google'],
        mediums: ['cpc', 'pmax'],
        channelGroups: ['Cross-network', 'Paid Search'],
        start: '2026-02-25',
        end: '2026-03-20',
      },
      {
        pagePath: '/contact',
        sources: ['google'],
        mediums: ['cpc', 'pmax'],
        channelGroups: ['Cross-network', 'Paid Search'],
        start: '2026-02-25',
        end: '2026-03-20',
      },
      {
        pagePath: '/overhead-cable-tools',
        sources: ['google'],
        mediums: ['cpc', 'pmax'],
        channelGroups: ['Cross-network', 'Paid Search'],
        start: '2026-02-25',
        end: '2026-03-20',
      },
    ],
    campaignStart: '2026-02-25',
    campaignEnd: '2026-03-20',
    beforeStart: '2026-01-28',
    beforeEnd: '2026-02-24',
    afterStart: '2026-03-21',
    afterEnd: '2026-04-17',
    status: 'Draft',
    executiveSummary:
      'The Jameson Rodders — Select Your Rodder campaign drove a campaign-period lift in rodder/selector traffic and tracked website conversions. The campaign generated 169K+ paid impressions, 2.1K+ paid clicks, 31 tracked conversions, 4 ad-attributed purchases, $5.7K in ad-attributed revenue, and two product-specific Act-On sends during the campaign window. The Meta row is treated as a traffic-driving website-conversion campaign, not a native lead-form CPL story. This wrap-up is limited to digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, social, and online sales.',
    canClaim: [
      'The campaign drove a measurable campaign-period lift across the rodder page, selector/guide pages, and Google-confirmed destination pages.',
      'Google PMax drove the largest tracked conversion volume and most of the ad-attributed purchase/revenue signal.',
      'Meta appears to be a traffic-driving website-conversion campaign for this flight; its CPL should be read as website conversion cost, not native instant-form lead cost.',
      'Act-On supported the campaign with the 02-23 Select Your Rodder launch email plus an in-window Rodders In-Stock email.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as a website-traffic and conversion campaign: Meta helped drive website conversion activity while Google PMax carried the higher-intent conversion and ecommerce signal.',
      'Keep the Rodders campaign, selector/guide pages, and Google destination-page evidence together so the report does not overcount unrelated broad catalog traffic.',
      'Ask Bob to validate whether tracked website conversions and ad-attributed purchases translated into qualified distributor or sales conversations.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'The Meta campaign appears twice in the source warehouse under duplicate/renamed campaign names; this wrap-up intentionally uses the dated 02-23 Meta campaign name plus Google PMax to avoid double counting.',
      'Composio/Google Ads landing-page QA confirmed most Google PMax clicks landed on /duct-rodders, with small click volumes to /where-to-buy, /fish-tapes-fish-rods, /lp/selector-tool-intro, /products, /contact, /fiber-installation, /cable-reel-handling, and /overhead-cable-tools; broad secondary pages are included only as Google/CPC campaign-window traffic.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Select Your Rodder', 'Rodders In-Stock email'],
  },
  {
    slug: 'jameson-tree-tools-distributor-stock-up-awareness-2026-02-10',
    brand: 'Jameson',
    product: 'Distributor Stock Up',
    parentProduct: 'Arborist and Vegetation Management',
    campaignGroupName: 'Jameson Tree Tools — Distributor Stock Up Awareness — Feb-Apr 2026',
    campaignNames: [
      '02-09: Tree Tools-Distributor Stock Up',
    ],
    sourceMediumPagePaths: [
      '/lp/tree-care-merchandiser-promo',
    ],
    campaignStart: '2026-02-10',
    campaignEnd: '2026-04-10',
    beforeStart: '2026-01-13',
    beforeEnd: '2026-02-09',
    afterStart: '2026-04-11',
    afterEnd: '2026-05-08',
    status: 'Draft',
    executiveSummary:
      'The Jameson Tree Tools — Distributor Stock Up Awareness campaign is keyed to the dated 02-09 campaign label, but the source warehouse begins measurable delivery on 2026-02-10 and runs through 2026-04-10. The Meta awareness flight drove 386K paid impressions, 592 paid clicks, and $1.1K in spend to /lp/tree-care-merchandiser-promo, with no tracked leads, purchases, or ad-attributed revenue in the ads data. GA4 traffic on the dedicated merchandiser-promo page appears primarily during the campaign window, with 374 scoped campaign-period sessions and no purchases/revenue. The report includes the supporting Tree Tools merchandising email sequence and intentionally excludes the undated/renamed Distributor Stock Up-Awareness row to avoid double counting.',
    canClaim: [
      'This is a Meta awareness campaign for the Arborist and Vegetation Management / Tree Tools distributor-stock-up audience.',
      'The active warehouse delivery window is 2026-02-10 through 2026-04-10, even though the campaign label is 02-09.',
      'The dedicated /lp/tree-care-merchandiser-promo landing page is the campaign destination in the Meta ad rows and the scoped GA4 landing page for this wrap-up.',
      'The 02-09 Tree Tools merchandising email sequence supported the same distributor-stock-up promotion across February and March.',
    ],
    cannotClaim: [
      'Lead generation performance; the ads data shows zero tracked leads/conversions for this awareness flight.',
      'Online sales lift or ROAS; the scoped GA4 landing page and ad platform show no purchases/revenue for this campaign.',
      'Total distributor/offline sales impact or stock-up order volume.',
      'Performance for later Tree Tools, Added Value Kit, Hot-Stick, or HERO campaigns that ran in March/April/June.',
    ],
    recommendations: [
      'Tell this as a distributor-awareness and merchandising-support campaign, not a direct lead-gen or ecommerce win.',
      'Use reach, frequency/context, landing-page visits, and the email sequence as the core story because tracked leads and online revenue are zero in the dashboard data.',
      'Keep this report scoped to the dated 02-09 campaign row and dedicated merchandiser-promo landing page so the undated duplicate and later Tree Tools campaigns do not contaminate the read.',
      'Ask Bob or the sales/distributor team whether the stock-up promotion created offline purchase orders or distributor conversations that are not present in the dashboard warehouse.',
    ],
    caveats: [
      'The source warehouse contains an undated/renamed duplicate-looking row, Distributor Stock Up-Awareness, with nearly identical dates and metrics; this wrap-up intentionally uses only the dated 02-09 row to avoid double counting.',
      'The campaign label is 02-09, but the active ad data starts on 2026-02-10. The report window uses the actual first/last source dates: 2026-02-10 to 2026-04-10.',
      'Rows are stored under product Other in the warehouse, so this saved wrap-up explicitly scopes the campaign by exact campaign name and landing page rather than relying on the product dropdown.',
      'GA4 landing-page reporting is limited to /lp/tree-care-merchandiser-promo; broader Tree Tools, Arboriculture, Hot-Stick, Added Value Kit, and product/category pages are excluded from the core campaign story.',
      'Meta creative image URLs for this older campaign have expired in the source warehouse, so the creative preview may rely on Facebook Ads Library preview links rather than cached local image assets.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: [
      'Jameson Tools - Tree Tools Promo',
      '02-09 Tree Tools Merchandising Campaign',
      'Tree Tools Merchandising Campaign',
    ],
  },
  {
    slug: 'ronin-material-lifting-awareness-2026-04-23',
    brand: 'Ronin',
    product: 'Material Lifting',
    parentProduct: 'Material Lifting',
    campaignGroupName: 'Ronin Material Lifting Awareness — Apr-May 2026',
    campaignNames: [
      '[SALES] 4-20: Ronin-Material Lifting',
      '[LEAD] 4-20: Ronin-Material Lifting',
    ],
    sourceMediumPagePaths: ['/lp/ronin-tl-power-ascender-material-handling'],
    campaignStart: '2026-04-23',
    campaignEnd: '2026-05-22',
    beforeStart: '2026-03-26',
    beforeEnd: '2026-04-22',
    afterStart: '2026-05-23',
    afterEnd: '2026-06-19',
    status: 'Draft',
    executiveSummary:
      'The Ronin Material Lifting awareness campaign is keyed to the 4-20 campaign label, with measurable paid activity beginning on 2026-04-23 and running through 2026-05-22. Using the dated Ronin Google and Meta rows only, the flight generated 215.5K paid impressions, 5.4K paid clicks, 138 tracked conversions, and 1 ad-attributed purchase. GA4 reporting is intentionally scoped to the dedicated /lp/ronin-tl-power-ascender-material-handling landing page so broader Ronin home, product, support, and Titan Lift pages do not contaminate the report. The supporting 04-20 Ronin Material Handling email deployed on 2026-04-30 with 15.5K sends and 1.4K clicks.',
    canClaim: [
      'This Ronin Material Lifting flight included both Google and Meta rows in the ads warehouse.',
      'The dedicated /lp/ronin-tl-power-ascender-material-handling landing page was the campaign destination for website-driving rows and the scoped GA4 landing page for this report.',
      'The paid campaign produced tracked conversions and one ad-attributed purchase; ad-attributed revenue is zero in the warehouse.',
      'The 04-20 Act-On email supported the campaign with a product-specific Ronin Material Handling send during the report window.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco/Ronin sales channels.',
      'Revenue performance from the ad-attributed purchase, because the warehouse purchase value is zero for this flight.',
      'Performance for broad Ronin pages, unrelated powered-ascender products, or support/service pages, which are excluded from the core GA4 scope.',
    ],
    recommendations: [
      'Tell this as a high-reach lead/conversion campaign rather than a revenue campaign, because the warehouse shows tracked conversions and one purchase but no ad-attributed revenue.',
      'Keep the dashboard scoped to /lp/ronin-tl-power-ascender-material-handling so broad Ronin site traffic does not dilute the material-lifting read.',
      'Use CPL as the primary efficiency metric; ROAS should remain caveated as zero because ad-attributed revenue is not captured for this flight.',
      'Ask the Ronin/Spartaco team to validate whether the 138 tracked conversions and the email click volume generated qualified sales conversations or offline orders.',
    ],
    caveats: [
      'The campaign label is 4-20, but the first measurable paid rows are on 2026-04-23. The report window uses 2026-04-23 to 2026-05-22 based on the active dated campaign rows.',
      'Meta delivery includes website-driving rows to the Ronin material-handling landing page and later rows whose destination is stored as fb.me; this dashboard groups them under the dated Ronin Material Lifting paid flight.',
      'GA4 landing-page reporting is limited to /lp/ronin-tl-power-ascender-material-handling; broad Ronin home, product, support, powered-ascender, Titan Lift, and service pages are excluded from the core campaign story.',
      'The ads warehouse records one Google-attributed purchase but $0 ad-attributed revenue, so ROAS is intentionally shown as zero/not revenue-positive rather than inferred from offline sales.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco/Ronin sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['04-20 Ronin Material Handling', 'Ronin Material Handling', 'Ronin-Material Lifting'],
  },
  {
    slug: 'jameson-tree-tools-hero-vine-pullers-awareness-2026-05-07',
    brand: 'Jameson',
    product: 'Vine Pullers',
    parentProduct: 'Vine Pullers',
    campaignGroupName: 'Jameson Tree Tools — HERO Vine Pullers Awareness — May 2026',
    campaignNames: [
      '[SALES] Performance Max | 05-04: Tree Tools-HERO Vine Pullers',
      '[LEAD] 05-04: Tree Tools-HERO Vine Pullers',
      '[LEAD] [Arborist] 05-04: Tree Tools-HERO Vine Pullers',
    ],
    sourceMediumPagePaths: ['/lp/jameson-tree-tools-hero-vine-pullers'],
    campaignStart: '2026-05-07',
    campaignEnd: '2026-05-29',
    beforeStart: '2026-04-09',
    beforeEnd: '2026-05-06',
    afterStart: '2026-05-30',
    afterEnd: '2026-06-26',
    status: 'Draft',
    executiveSummary:
      'The Jameson Tree Tools — HERO Vine Pullers awareness campaign is keyed to the 05-04 campaign label, with measurable paid activity beginning on 2026-05-07 and running through 2026-05-29. Using the dated Google/PMax, Meta, and Arborist Meta rows only, the flight generated 102.4K paid impressions, 3.8K paid clicks, 116 tracked conversions, 6 ad-attributed purchases, and $2.8K in ad-attributed revenue. GA4 reporting is intentionally scoped to the dedicated /lp/jameson-tree-tools-hero-vine-pullers landing page so the older /lp/jameson-vine-pullers page, broad vine-puller category pages, and Hot-Stick/adaptable-vine-puller pages do not contaminate the report. The supporting 05-04 Act-On email deployed on 2026-05-14 with 22.1K sends and 399 clicks.',
    canClaim: [
      'This HERO Vine Pullers flight included Google/PMax, Meta, and Arborist Meta rows in the ads warehouse.',
      'The dedicated /lp/jameson-tree-tools-hero-vine-pullers landing page was the campaign destination for the website-driving rows and the scoped GA4 landing page for this report.',
      'The paid campaign produced tracked conversions, ad-attributed purchases, and ad-attributed revenue across the dated Google/PMax and Meta rows.',
      'The 05-04 Act-On email supported the campaign with a product-specific HERO Vine Pullers send during the report window.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Performance for the earlier 02-23 Vine Pullers campaign, which used a different landing page and is a separate report.',
      'Performance for broad Vine Pullers category/product pages or the Hot-Stick/adaptable-vine-puller page, which are excluded from the core GA4 scope.',
    ],
    recommendations: [
      'Tell this as a strong conversion and revenue follow-up to the earlier Vine Pullers flight: Google/PMax supplied high-intent conversions and purchases, while Meta/Arborist rows added reach and conversion volume.',
      'Keep the dashboard scoped to /lp/jameson-tree-tools-hero-vine-pullers so the earlier Vine Pullers page and broad category pages do not dilute the HERO read.',
      'Use CPL and ad-attributed ROAS together because this flight has both tracked conversion volume and paid revenue signals.',
      'Ask Bob to validate whether the Arborist leads and ad-attributed purchases translated into distributor or offline orders beyond the online warehouse values.',
    ],
    caveats: [
      'The campaign label is 05-04, but the first measurable paid row is on 2026-05-07. The report window uses 2026-05-07 to 2026-05-29 based on the active dated campaign rows.',
      'The 05-04 Meta activity includes a website-driving row and a later Arborist-labeled row whose destination is stored as fb.me; this dashboard groups them under the dated HERO Vine Pullers paid flight and separates source/medium outcomes where the warehouse provides them.',
      'GA4 landing-page reporting is limited to /lp/jameson-tree-tools-hero-vine-pullers; the older /lp/jameson-vine-pullers page, broad Vine Pullers category pages, and Hot-Stick/adaptable-vine-puller pages are excluded from the core campaign story.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['05-04: Tree Tools-HERO Vine Pullers', 'HERO Vine Pullers'],
  },
  {
    slug: 'jameson-tree-tools-hero-alum-poles-awareness-2026-04-21',
    brand: 'Jameson',
    product: 'Aluminum Poles',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson Tree Tools — HERO Alum Poles Awareness — Apr-May 2026',
    campaignNames: [
      '[LEAD] Performance Max | 4-20: Tree Tools-HERO Alum Poles',
      '[LEAD] 4-20: Tree Tools-HERO Alum Poles',
    ],
    sourceMediumPagePaths: [
      '/lp/jameson-aluminum-ta-12f-ta-16f-telescoping-pole',
    ],
    campaignStart: '2026-04-21',
    campaignEnd: '2026-05-22',
    beforeStart: '2026-03-24',
    beforeEnd: '2026-04-20',
    afterStart: '2026-05-23',
    afterEnd: '2026-06-19',
    status: 'Draft',
    executiveSummary:
      'The Jameson Tree Tools — HERO Alum Poles awareness campaign is keyed to the 4-20 campaign label, with measurable paid and email activity beginning on 2026-04-21 and paid delivery running through 2026-05-22. Using the dated campaign rows only, the flight generated 154.0K paid impressions, 6.0K paid clicks, 118 tracked conversions, 5 ad-attributed purchases, and $2.9K in ad-attributed revenue. GA4 reporting is intentionally scoped to the dedicated /lp/jameson-aluminum-ta-12f-ta-16f-telescoping-pole HERO landing page so the earlier Aluminum Telescoping Pole campaign page and broad telescoping-pole category/product pages do not contaminate the report. The supporting 04-20 Act-On email launched on 2026-04-21 with 7.8K sends and 115 clicks.',
    canClaim: [
      'This HERO Alum Poles flight included both Google/PMax and Meta rows in the ads warehouse.',
      'The dedicated /lp/jameson-aluminum-ta-12f-ta-16f-telescoping-pole landing page was the campaign destination in Meta ad rows and the scoped GA4 landing page for this report.',
      'The paid campaign produced tracked conversions, ad-attributed purchases, and ad-attributed revenue across the dated Google/PMax and Meta rows.',
      'The 04-20 Act-On email supported launch with a product-specific HERO Aluminum Poles message on the first measurable campaign day.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Performance for the earlier 02-16 Aluminum Poles campaign, which used a different landing page and is a separate report.',
      'Performance for the undated/short-lived HERO Alum Poles duplicate row or the single Ronin-labeled PMax row, which are excluded to avoid scope contamination.',
    ],
    recommendations: [
      'Tell this as a strong paid reach, conversion, and ad-attributed revenue story: both channels drove conversion volume, while Meta supplied most ad-attributed purchases/revenue.',
      'Keep the story centered on the HERO Aluminum TA-12F/TA-16F landing page instead of broad telescoping-pole category/product pages or the earlier Aluminum Telescoping Pole LP.',
      'Use CPL and ad-attributed ROAS together because this flight has both high conversion volume and revenue signals.',
      'Ask Bob to validate whether the high tracked-conversion volume translated into qualified distributor or sales conversations offline.',
    ],
    caveats: [
      'The campaign label is 4-20, but the first measurable paid/email rows are on 2026-04-21. The report window uses 2026-04-21 to 2026-05-22 based on the active dated campaign rows.',
      'The source warehouse also contains an overlapping short-lived Meta row, [LEAD] HERO Alum Poles, and a single Ronin-labeled [SALES] Tree Tools-HERO Alum Poles | Pmax row; this wrap-up uses only the dated Jameson Google/PMax and dated Jameson Meta rows to avoid double counting or cross-brand contamination.',
      'GA4 landing-page reporting is limited to /lp/jameson-aluminum-ta-12f-ta-16f-telescoping-pole; the earlier /lp/jameson-aluminum-telescoping-pole page, broad telescoping-pole category pages, and product pages are excluded from the core campaign story.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['04-20 Tree Tools HERO Aluminum Poles', 'HERO Aluminum Poles', 'HERO Alum Poles'],
  },
  {
    slug: 'jameson-tree-tools-added-value-kit-awareness-2026-03-19',
    brand: 'Jameson',
    product: 'Added Value Kit',
    parentProduct: 'Added Value Kit',
    campaignGroupName: 'Jameson Tree Tools — Added Value Kit Awareness — Mar-Apr 2026',
    campaignNames: [
      '[LEAD] Performance Max | 03-23: Tree Tools-Added Value Kit',
      '[LEAD] 03-23: Tree Tools-Added Value Kit',
    ],
    sourceMediumPagePaths: [
      '/lp/jameson-value-added-tree-care-tools',
      '/lp/jameson-value-added-tree-care-tools/',
    ],
    campaignStart: '2026-03-18',
    campaignEnd: '2026-04-10',
    beforeStart: '2026-02-18',
    beforeEnd: '2026-03-17',
    afterStart: '2026-04-11',
    afterEnd: '2026-05-08',
    status: 'Draft',
    executiveSummary:
      'The Jameson Tree Tools — Added Value Kit awareness campaign is reported against the Monday.com window of 2026-03-18 to 2026-04-10, with measurable paid delivery beginning on 2026-03-19. Using the dated campaign rows only, the flight generated 87.8K paid impressions, 2.4K paid clicks, 41 tracked conversions, 11 ad-attributed purchases, and $2.3K in ad-attributed revenue. GA4 reporting is intentionally scoped to the dedicated /lp/jameson-value-added-tree-care-tools landing page, which carried the campaign traffic and recorded online purchases during the campaign window. The supporting 03-23 Act-On sequence included three general Tree Tools Added Value Kit emails during the Monday.com campaign window.',
    canClaim: [
      'This Added Value Kit flight included both Google/PMax and Meta rows in the ads warehouse.',
      'The dedicated /lp/jameson-value-added-tree-care-tools landing page was the campaign destination in Meta ad rows and the scoped GA4 landing page for this report.',
      'The paid campaign produced tracked conversions, ad-attributed Meta purchases, and ad-attributed Meta revenue.',
      'The 03-23 Act-On email sequence supported the campaign with three Added Value Kit messages during the Monday.com report window.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Performance for the later 06-08 Added Value Kit audience-specific campaign, which is a separate flight.',
      'Closed-won sales or distributor purchase orders without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Tell this as one of the stronger mixed conversion-and-revenue stories: Meta produced the ad-attributed purchases/revenue while Google/PMax added incremental tracked conversions at lower CPL.',
      'Keep the dashboard scoped to /lp/jameson-value-added-tree-care-tools so broad Tree Tools, pole-kit, telescoping-pole, and later campaign pages do not contaminate the read.',
      'Use CPL, ad-attributed ROAS, and the three-email support sequence together in the talk track because this flight has both lead/conversion volume and revenue signals.',
      'Ask Bob to validate whether any follow-up distributor activity after 2026-04-10 created offline orders not captured in online revenue.',
    ],
    caveats: [
      'This report is labeled to match the Monday.com campaign dates of 2026-03-18 through 2026-04-10. The first measurable paid rows begin on 2026-03-19, so paid metrics naturally remain zero on the first boundary day.',
      'The source warehouse also contains a renamed duplicate Meta row, [LEAD] Jameson Tree Tools: Added Value Kit-Awareness, with the same metrics/date range as the dated 03-23 Meta row; this wrap-up uses only the dated row to avoid double counting.',
      'GA4 landing-page reporting is limited to /lp/jameson-value-added-tree-care-tools; broad Tree Tools pages, product/category kit pages, aluminum-pole pages, and the later 06-08 Added Value Kit campaign are excluded from the core campaign story.',
      'The source data classifies the paid ads under Long Handled Tools / Tree Tools rather than a standalone Added Value Kit product; this saved wrap-up explicitly scopes the campaign by exact campaign names and the dedicated landing page.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: [
      '03-23 Tree Tools : Added Value Kit - email 1',
      '03-23 Tree Tools: Added Value Kit email #2',
      '03-23 Tree Tools: Added Value Kit - email #3',

    ],
  },
  {
    slug: 'jameson-vine-pullers-awareness-2026-02-24',
    brand: 'Jameson',
    product: 'Vine Pullers',
    parentProduct: 'Vine Pullers',
    campaignGroupName: 'Jameson Vine Pullers — Awareness — Feb-Mar 2026',
    campaignNames: [
      '[LEAD] Performance Max | 02-23: Jameson Vine Pullers',
      '[LEAD] 02-23: Jameson Vine Pullers',
    ],
    sourceMediumPagePaths: [
      '/lp/jameson-vine-pullers',
    ],
    campaignStart: '2026-02-24',
    campaignEnd: '2026-03-20',
    beforeStart: '2026-01-27',
    beforeEnd: '2026-02-23',
    afterStart: '2026-03-21',
    afterEnd: '2026-04-17',
    status: 'Draft',
    executiveSummary:
      'The Jameson Vine Pullers awareness campaign is keyed to the 02-23 campaign label, but measurable paid and email activity begins on 2026-02-24 and Google/PMax runs through 2026-03-20. Using the dated campaign rows only, the flight generated 161.5K paid impressions, 4.2K paid clicks, 73 tracked conversions, no ad-attributed purchases, and no ad-attributed revenue. GA4 reporting is intentionally scoped to the dedicated /lp/jameson-vine-pullers campaign page, which carried the campaign traffic and recorded 3 GA4 purchases with $0 recorded revenue during the campaign window. The supporting 02-23 Act-On email launched on 2026-02-24 with 7.9K sends and 109 clicks.',
    canClaim: [
      'This Vine Pullers flight included both Google/PMax and Meta rows in the ads warehouse.',
      'The dedicated /lp/jameson-vine-pullers landing page was the campaign destination in Meta ad rows and the scoped GA4 landing page for this report.',
      'The paid campaign produced tracked conversions, led by Google/PMax conversion volume.',
      'The 02-23 Act-On email supported the launch with a product-specific Vine Pullers message on the first measurable campaign day.',
    ],
    cannotClaim: [
      'Ad-attributed ecommerce revenue or ROAS; the ad rows show no purchases/revenue for this flight.',
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Performance for the later 05-04 HERO Vine Pullers campaign, which is a separate flight.',
    ],
    recommendations: [
      'Tell this as a traffic and tracked-conversion campaign rather than a revenue campaign, because ad-attributed purchases/revenue are zero.',
      'Keep the story centered on /lp/jameson-vine-pullers so the later HERO Vine Pullers page and broad Tree Tools/Hot-Stick vine-puller pages do not contaminate the report.',
      'Use CPL as the primary efficiency metric; ROAS should remain caveated as zero/no ad-attributed revenue.',
      'Ask Bob to validate whether the tracked conversions and GA4 purchases represented qualified distributor or sales conversations offline.',
    ],
    caveats: [
      'The campaign label is 02-23, but the first measurable paid/email rows are on 2026-02-24. The report window uses the actual source dates: 2026-02-24 to 2026-03-20.',
      'The source warehouse also contains duplicate/overlapping Meta rows, including [LEAD] Jameson Vine Pullers and [LEAD] Vine Pullers​ | LL%; this wrap-up uses only the dated [LEAD] 02-23 Meta row plus Google/PMax to avoid double counting.',
      'GA4 landing-page reporting is limited to /lp/jameson-vine-pullers; broad Vine Pullers category pages, Hot-Stick/adaptable-vine-puller pages, and the later 05-04 HERO Vine Pullers page are excluded from the core campaign story.',
      'Meta creative image URLs for this older campaign may expire in the source warehouse, so the creative preview may rely on Facebook Ads Library preview links rather than cached local image assets.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['02-23 Jameson Vine Pullers', 'Jameson Vine Pullers'],
  },
  {
    slug: 'jameson-aluminum-poles-awareness-2026-02-18',
    brand: 'Jameson',
    product: 'Aluminum Poles',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson Aluminum Poles — Awareness — Feb-Mar 2026',
    campaignNames: [
      '[LEAD] Performance Max | 02-16: Jameson Aluminum Poles',
      '[LEAD] 02-16: Jameson Aluminum Poles',
    ],
    sourceMediumPagePaths: [
      '/lp/jameson-aluminum-telescoping-pole',
    ],
    campaignStart: '2026-02-18',
    campaignEnd: '2026-03-13',
    beforeStart: '2026-01-21',
    beforeEnd: '2026-02-17',
    afterStart: '2026-03-14',
    afterEnd: '2026-04-10',
    status: 'Draft',
    executiveSummary:
      'The Jameson Aluminum Poles awareness campaign is keyed to the 02-16 campaign label, with measurable Google/PMax and email support beginning on 2026-02-18, Meta beginning on 2026-02-19, and both paid channels ending on 2026-03-13. Using the dated campaign rows only, the flight generated 92.1K paid impressions, 2.9K paid clicks, 65 tracked conversions, 3 ad-attributed purchases, and $1.8K in ad-attributed revenue. GA4 reporting is intentionally scoped to the dedicated /lp/jameson-aluminum-telescoping-pole campaign page, which carried the campaign traffic story without mixing in broad telescoping-pole product and category pages. The supporting 02-16 Act-On email launched on 2026-02-18 with 7.9K sends and 108 clicks.',
    canClaim: [
      'This Aluminum Poles flight included both Google/PMax and Meta rows in the ads warehouse.',
      'The dedicated /lp/jameson-aluminum-telescoping-pole landing page was the campaign destination in the Meta ad rows and the scoped GA4 landing page for this report.',
      'The paid campaign produced both tracked conversions and ad-attributed Meta purchases/revenue.',
      'The 02-16 Act-On email supported the launch with a product-specific Aluminum Poles message on the first measurable campaign day.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Performance for the later 04-20 HERO Alum Poles campaign, which is a separate flight.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Tell this as a mixed awareness and conversion story: Meta supplied the ad-attributed purchases/revenue while Google/PMax carried higher tracked conversion volume.',
      'Keep the story centered on the dedicated Aluminum Telescoping Pole landing page instead of broad telescoping-pole product/category traffic.',
      'Use CPL and ad-attributed ROAS together in the talk track because this flight has both conversion volume and Meta-attributed revenue.',
      'Ask Bob to validate whether the tracked conversions and purchases translated into qualified distributor or sales conversations.',
    ],
    caveats: [
      'The campaign label is 02-16, but the first measurable source rows are the 2026-02-18 Google/PMax row and 2026-02-18 email; Meta begins on 2026-02-19. The report window uses 2026-02-18 to 2026-03-13.',
      'The source warehouse also contains an undated/renamed duplicate Meta row, [LEAD] Jameson Aluminum Poles | RMKT + Primer Audiences + Advantage ON, with the same metrics/date range as the dated 02-16 Meta row; this wrap-up uses only the dated row to avoid double counting.',
      'GA4 landing-page reporting is limited to /lp/jameson-aluminum-telescoping-pole; broad telescoping-pole category pages, product pages, and the later 04-20 HERO Alum Poles campaign page are excluded from the core campaign story.',
      'Meta creative image URLs for this older campaign have expired in the source warehouse, so the creative preview may rely on Facebook Ads Library preview links rather than cached local image assets.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['02-16 Jameson Aluminum Poles', 'Jameson Aluminum Poles'],
  },
  {
    slug: 'jameson-electrician-tools-cable-benders-2026-03-11',
    brand: 'Jameson',
    product: 'Cable Benders',
    parentProduct: 'Cable Benders',
    campaignGroupName: 'Jameson Electrician Tools — Cable Benders',
    campaignNames: [
      '[LEAD] 03-09: Electrician Tools- Cable Benders',
      '[SALES] 03-09: Electrician Tools- Cable Benders',
    ],
    sourceMediumPagePaths: [
      '/lp/bulldog-cable-benders',
      '/lp/bulldog-cable-benders/',
      '/bulldog-bender',
      '/product-category/wiring-splicing-tools/cable-bending',
      '/product-category/all/accessories/cable-bender-head',
      '/download/brochure-bulldog-bender',
      '/spartaco-acquires-bulldog-bender-cable-bending-made-easy',
      '/spartaco-acquires-bulldog-bender',
    ],
    campaignStart: '2026-03-11',
    campaignEnd: '2026-03-31',
    beforeStart: '2026-02-11',
    beforeEnd: '2026-03-10',
    afterStart: '2026-04-01',
    afterEnd: '2026-04-28',
    status: 'Draft',
    executiveSummary:
      'The Jameson Electrician Tools — Cable Benders campaign ran as a March Meta + Google sales/lead flight for the Bulldog Cable Bender product family. Using the dated 03-09 rows only, the campaign generated 103K paid impressions, 4.5K paid clicks, 44 tracked conversions, 6 ad-attributed purchases, and $1.7K in ad-attributed revenue. Scoped Cable Benders pages rose from 184 pre-period sessions to 2,998 campaign-period sessions, led by /lp/bulldog-cable-benders, and GA4 recorded 7 purchases / $1.5K revenue on the landing page during the campaign window. The campaign also had one product-specific Act-On email with 7.4K sends and 138 clicks. This wrap-up is intentionally scoped to the dated 03-09 Cable Benders rows, Bulldog Cable Benders landing/product pages, Act-On, GA4, and online sales — not broad Electrician Tools or unrelated battery/bending-tool pages.',
    canClaim: [
      'This Cable Benders flight included both Meta and Google rows in the ads warehouse.',
      'The dedicated /lp/bulldog-cable-benders landing page was the primary campaign-period traffic and ecommerce destination in GA4.',
      'Scoped Cable Benders sessions and landing-page ecommerce rose sharply during the campaign window versus the prior four weeks.',
      'The 03-09 Act-On email supported the launch with a product-specific Bulldog Bender message.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Performance for broad Electrician Tools, unrelated battery-powered bending tools, or Cut/Crimp tools.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Tell this as a strong landing-page traffic and ecommerce story: the dedicated Bulldog Cable Benders LP carried almost all campaign-period scoped sessions and all scoped GA4 revenue.',
      'Use both ad-platform purchases and GA4 landing-page purchases in the talk track, while keeping them clearly labeled as separate attribution systems.',
      'Keep this report scoped to Cable Benders/Bulldog Bender pages rather than broad Electrician Tools or adjacent bending/cut-crimp categories.',
      'Ask Bob to validate whether the tracked conversions and online purchases translated into qualified distributor or sales conversations.',
    ],
    caveats: [
      'The source warehouse also contains an undated duplicate/renamed Meta row, [LEAD] Jameson Electrician Tools: Cable Benders, with the same metrics as the dated 03-09 Meta row; this wrap-up uses only the dated 03-09 row to avoid double counting.',
      'Core GA4 totals are limited to Bulldog Cable Bender landing/product/support pages; broad bending-tool, battery-powered-tool, and cut/crimp pages are excluded from the product story unless they explicitly identify Cable Benders.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['3-09 Cable Benders Campaign', 'One Cable Bending Tool for Big Wire Jobs'],
  },
  {
    slug: 'jameson-hot-stick-tree-tools-2026-03-05',
    brand: 'Jameson',
    product: 'Hot-Stick',
    parentProduct: 'Hot-Stick',
    campaignGroupName: 'Jameson Hot-Stick Tree Tools — Mar 2026',
    campaignNames: [
      '[LEAD] 03-02: Jameson Hot-Stick Tree Tools | Interests',
      '[LEAD] Performance Max | 03-02: Jameson Hot-Stick Tree Tools',
    ],
    sourceMediumPagePaths: [
      '/lp/hot-stick-tools',
    ],
    campaignStart: '2026-03-05',
    campaignEnd: '2026-03-27',
    beforeStart: '2026-02-05',
    beforeEnd: '2026-03-04',
    afterStart: '2026-03-28',
    afterEnd: '2026-04-24',
    status: 'Draft',
    executiveSummary:
      'The Jameson Hot-Stick Tree Tools campaign ran as a March Google PMax + Meta interests flight, separate from the later/current HERO Hot Stick campaign. The campaign generated 53.9K paid impressions, 1,587 paid clicks, 23 tracked conversions, 2 ad-attributed purchases, and $1.0K in ad-attributed revenue. GA4 reporting is intentionally scoped to the clean campaign page only (/lp/hot-stick-tools), which rose from 72 pre-period sessions to 851 campaign-period sessions. The campaign also had one product-specific Act-On email with 7.4K sends and 124 clicks. This wrap-up is intentionally scoped to the dated 03-02 Hot-Stick campaign rows, the dedicated Hot-Stick campaign page, Act-On, GA4, and online sales — not the later HERO Hot Stick flight or broader Tree Tools campaigns/pages.',
    canClaim: [
      'This March Hot-Stick flight included both Meta and Google/PMax rows in the ads warehouse.',
      'The dedicated /lp/hot-stick-tools landing page was the primary campaign-period traffic destination in GA4.',
      'The campaign period produced a clear lift on the dedicated campaign page versus the prior four weeks.',
      'The 03-02 Act-On email supported the launch with a product-specific Hot-Stick message.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'The later/current HERO Hot Stick campaign performance; that is a separate flight and intentionally excluded here.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Tell this as a Hot-Stick-specific traffic and conversion campaign, with Google/PMax and Meta working together during the March run.',
      'Keep this report separate from the later HERO Hot Stick campaign and from broad Tree Tools / Added Value Kit reporting.',
      'Use the dedicated campaign-page lift and product-specific email support as the core narrative, rather than broad Tree Tools or Hot-Stick category/product-page ecommerce.',
      'Ask Bob to validate whether the tracked conversions and ad-attributed purchases translated into qualified distributor or sales conversations.',
    ],
    caveats: [
      'The source warehouse also contains an undated duplicate/renamed Meta row, [LEAD] Jameson Hot-Stick Tree Tools | Interests, with the same metrics as the dated 03-02 Meta row; this wrap-up uses only the dated 03-02 row to avoid double counting.',
      'The later/current 06-01 Tree Tools-HERO Hot Stick Tree Tools flight is intentionally excluded from this March Hot-Stick report.',
      'The March/April comparison periods contain other Tree Tools activity, including Tree Tools merchandiser and Added Value Kit campaigns; core GA4 totals are therefore limited to the dedicated /lp/hot-stick-tools campaign page instead of broad Tree Tools, Hot-Stick category, or product pages.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['03-02 Jameson Hot-Stick Tree Tools', 'One Hot Stick. More Ways to get the Job Done.'],
  },
  {
    slug: 'jameson-tree-tools-hero-hot-stick-tree-tools-2026-06-04',
    brand: 'Jameson',
    product: 'Hot-Stick',
    parentProduct: 'Hot-Stick',
    campaignGroupName: 'Jameson Tree Tools — HERO Hot Stick Tree Tools — Jun 2026',
    campaignNames: [
      '[LEAD] Performance Max | 06-01: Tree Tools-HERO Hot Stick Tree Tools',
      '[LEAD] 06-01: Tree Tools-HERO Hot Stick Tree Tools',
      '[LEAD] 06-01: Tree Tools-HERO Hot Stick Tree Tools | Lead Ads',
    ],
    sourceMediumPagePaths: [
      '/lp/hot-stick-tools',
      '/lp/jameson-folding-pole-saw-with-universal-hotstick-adapter',
    ],
    campaignStart: '2026-06-04',
    campaignEnd: '2026-06-26',
    beforeStart: '2026-05-07',
    beforeEnd: '2026-06-03',
    afterStart: '2026-06-27',
    afterEnd: '2026-07-24',
    status: 'Draft',
    executiveSummary:
      'The Jameson Tree Tools — HERO Hot Stick Tree Tools campaign is keyed to the Monday.com window of 2026-06-04 through 2026-06-26, with Google/PMax, Meta website-conversion, and Meta Lead Ads rows included. The core Hot-Stick rows run through 2026-06-25, while small 2026-06-26 rows remain under the same campaign naming and are included so the dashboard dates match Monday.com. The paid campaign generated roughly 85.5K impressions, 2.9K clicks, 101 tracked conversions/leads, 1 ad-attributed purchase, and $272 in ad-attributed revenue. GA4 reporting is scoped to the dedicated Hot-Stick landing pages rather than broad Hot-Stick category/product pages, and the after-period should be treated as early/incomplete until the full 2026-07-24 post window is available.',
    canClaim: [
      'The June HERO Hot Stick campaign included Google/PMax, Meta website-conversion, and Meta Lead Ads rows in the ads warehouse.',
      'The dashboard uses the Monday.com-aligned 2026-06-04 to 2026-06-26 campaign window for easy cross-reference.',
      'The 2026-06-11 Act-On email supported the campaign with a product-specific HERO Hot Stick message.',
      'GA4 landing-page reporting is limited to the dedicated Hot-Stick landing pages, not broad Tree Tools or Hot-Stick product/category traffic.',
    ],
    cannotClaim: [
      'A complete four-week post-campaign read until the after window reaches 2026-07-24.',
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Tell this as a multi-channel HERO Hot Stick awareness/lead campaign, with Google/PMax carrying the strongest paid conversion and ad-attributed purchase signal and Meta/Lead Ads adding reach and form/conversion volume.',
      'Keep the March Hot-Stick Tree Tools campaign separate from this June HERO flight; the naming overlaps but the dates and campaign stories are different.',
      'Use the dedicated Hot-Stick landing-page view for the traffic story so broad product/category pages do not dilute the read.',
      'Treat after-period performance as directional until the 2026-07-24 post window is complete.',
    ],
    caveats: [
      'The core Hot-Stick-mapped paid rows run through 2026-06-25, but two small 2026-06-26 rows remain under the same campaign names; this report includes 2026-06-26 to match Monday.com and documents that mapping nuance.',
      'The 2026-06-26 Meta Lead Ads row is mapped as Other/Other/Other, and the 2026-06-26 Google row is product Other with Hot-Stick monday/parent product; both are included only because the campaign-name/date alignment matches Monday.com.',
      'The earlier March 03-02 Hot-Stick Tree Tools campaign is intentionally excluded from this June HERO report.',
      'GA4 landing-page reporting is scoped to /lp/hot-stick-tools and /lp/jameson-folding-pole-saw-with-universal-hotstick-adapter. Broader Hot-Stick product and category pages are intentionally excluded from the core landing-page story.',
      'The after window is 2026-06-27 to 2026-07-24, but the full four-week post-period is not yet available as of the build date, so early after-period metrics should not be overinterpreted.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['06-01: Tree Tools-HERO Hot Stick Tree Tools', 'HERO Hot Stick Tree Tools'],
  },
  {
    slug: 'jameson-fiber-driver-fishtape-driver-2026-05-07',
    brand: 'Jameson',
    product: 'Fiber Driver',
    parentProduct: 'Fiber Drivers',
    campaignGroupName: 'Jameson Fiber Driver V1: FISHTAPE DRIVER — May 2026',
    campaignNames: [
      '[LEAD] 05-04: Fiber Driver V1: FISHTAPE DRIVER',
    ],
    sourceMediumPagePaths: [
      '/lp/jameson-fiber-driver-fish-tape-driver',
      '/sand/lp/jameson-fiber-driver-fish-tape-driver',
      '/fiber-installation',
      '/product-category/fiber-installation',
      '/product-category/fiber-installation/page/2',
      '/lp/fiber-installation',
      '/product/fg-bs-kit1',
      '/product/fg-bs-kit2',
      '/sand/product/flat-drop-fiber-driver-conduit-adapters-10-mm',
      '/product/fg-4',
      '/product/fg-4f',
      '/product/fg-4sfp',
      '/product/fg-6',
      '/product/fg-6f',
      '/product/fg-6-3',
      '/product/fg-6-3f',
      '/product/fg-6-3w',
      '/product/fg-6pkg-1',
      '/product/fg-6pkg-2',
      '/product/fg-6pkg-3',
      '/product/fg-6pkg-7',
      '/product/fg-6sfp',
      '/product/fg-6x3',
      '/product/fg-6x3f',
      '/product/fg-6x3f-w',
      '/product/fg-8',
      '/product/fg-8f',
      '/product/fg-8sfp',
      '/product/fg-10',
      '/product/fg-10f',
      '/product/fg-10sfp',
      '/product/fg-11k',
      '/product/fg-12',
      '/product/fg-12f',
      '/product/fg-14k',
    ],
    campaignStart: '2026-05-07',
    campaignEnd: '2026-05-28',
    beforeStart: '2026-04-09',
    beforeEnd: '2026-05-06',
    afterStart: '2026-05-29',
    afterEnd: '2026-06-25',
    status: 'Draft',
    executiveSummary:
      'The Jameson Fiber Driver V1: FISHTAPE DRIVER campaign ran as a Meta-only website conversion/lead campaign in the dashboard ad data. The campaign generated 175K+ paid impressions, 3.1K paid clicks, 128 tracked conversions, 2 ad-attributed purchases, and $941 in ad-attributed revenue. Scoped Fiber Driver/Fish Tape Driver pages rose from 455 pre-period sessions to 1,623 campaign-period sessions, led by the dedicated /lp/jameson-fiber-driver-fish-tape-driver landing page. The campaign also had one product-specific Act-On email with 9.2K sends and 1.7K clicks. This wrap-up is intentionally scoped to the dated Meta campaign row, the dedicated Fiber Driver/Fish Tape Driver landing page, Fiber Driver product pages, Act-On, GA4, and online sales — not Air Boost, V2, or offline/distributor sales.',
    canClaim: [
      'The paid campaign data for this flight shows Meta only; no matching Google/PMax campaign row was found for the 2026-05-07 to 2026-05-28 run window.',
      'The dedicated Fiber Driver/Fish Tape Driver landing page was the primary campaign-period traffic destination in GA4.',
      'The campaign period produced a clear lift in scoped Fiber Driver landing-page and product-page sessions versus the prior four weeks.',
      'The Act-On email on 2026-05-21 strongly supported the push with high click volume.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'That Google ran for this specific V1 flight; only the dated Meta campaign row appears in the ads data for this window.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Tell this one as a Meta-led traffic/conversion campaign supported by a high-click Act-On email, not as a Google/PMax sales campaign.',
      'Confirm with the media team whether Google was intentionally not launched for this V1 flight or if the Google campaign used a different naming convention outside the current warehouse match.',
      'Keep this V1 Fishtape Driver report separate from Air Boost and V2 reporting; those are separate products/campaigns and should not be mixed into this page.',
      'Ask Bob to validate whether the tracked conversions and small number of online purchases translated into qualified distributor or sales conversations.',
    ],
    caveats: [
      'The ads warehouse shows only [LEAD] 05-04: Fiber Driver V1: FISHTAPE DRIVER during this 2026-05-07 to 2026-05-28 window; no matching Google row, Air Boost row, or V2 row is included in this exact campaign.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Fiber Driver-Fishtape Driver', 'Fish Tape into a Faster System', 'Fishtape Driver'],
  },
  {
    slug: 'jameson-fiber-driver-v2-fishtape-driver-utility-2026-05-07',
    brand: 'Jameson',
    product: 'Fiber Driver',
    parentProduct: 'Fiber Drivers',
    campaignGroupName: 'Jameson Fiber Driver V2: FISHTAPE DRIVER — Utility Audience — May 2026',
    campaignNames: [
      '[LEAD] 05-04: Fiber Driver V1: FISHTAPE DRIVER',
    ],
    paidMetricsSource: 'meta_ad_filter',
    metaAdNameIncludes: ['V2'],
    sourceMediumPagePaths: [
      '/lp/jameson-fiber-driver-fish-tape-driver',
      '/sand/lp/jameson-fiber-driver-fish-tape-driver',
      '/fiber-installation',
      '/product-category/fiber-installation',
      '/product-category/fiber-installation/page/2',
      '/lp/fiber-installation',
      '/product/fg-bs-kit1',
      '/product/fg-bs-kit2',
      '/sand/product/flat-drop-fiber-driver-conduit-adapters-10-mm',
      '/product/fg-4',
      '/product/fg-4f',
      '/product/fg-4sfp',
      '/product/fg-6',
      '/product/fg-6f',
      '/product/fg-6-3',
      '/product/fg-6-3f',
      '/product/fg-6-3w',
      '/product/fg-6pkg-1',
      '/product/fg-6pkg-2',
      '/product/fg-6pkg-3',
      '/product/fg-6pkg-7',
      '/product/fg-6sfp',
      '/product/fg-6x3',
      '/product/fg-6x3f',
      '/product/fg-6x3f-w',
      '/product/fg-8',
      '/product/fg-8f',
      '/product/fg-8sfp',
      '/product/fg-10',
      '/product/fg-10f',
      '/product/fg-10sfp',
      '/product/fg-11k',
      '/product/fg-12',
      '/product/fg-12f',
      '/product/fg-14k',
    ],
    campaignStart: '2026-05-07',
    campaignEnd: '2026-05-28',
    beforeStart: '2026-04-09',
    beforeEnd: '2026-05-06',
    afterStart: '2026-05-29',
    afterEnd: '2026-06-25',
    status: 'Draft',
    executiveSummary:
      'The Jameson Fiber Driver V2: FISHTAPE DRIVER utility-audience report treats the V2 creative/audience as its own saved wrap-up, even though the source warehouse stores it under the same 05-04 Fiber Driver/FISHTAPE DRIVER campaign naming convention as the earlier read. Using ad-name-level Meta rows that contain V2, this version generated 70.4K paid impressions, 1.6K paid clicks, 51 tracked conversions, 2 ad-attributed purchases, and $941 in ad-attributed revenue. The V2 creative is kept visually separate from the non-V2/Fiber Driver read in the creative section; GA4 still reports the shared Fiber Driver/Fish Tape Driver landing-page and product-page activity because the available GA4 data does not split sessions by Meta ad variant/audience. This page is intentionally separate from the telecom-category read and from Air Boost reporting.',
    canClaim: [
      'This page uses Meta ad-name-level rows containing V2 to separate the version-two utility-audience/creative read from the full 05-04 campaign rollup.',
      'The V2 variant produced 70.4K impressions, 1,553 clicks, 51 tracked conversions, 2 ad-attributed purchases, and $941.40 in ad-attributed revenue.',
      'The same Fiber Driver/Fish Tape Driver landing page and product pages generated 1,623 GA4 sessions and 463 engaged sessions during the campaign window, but those GA4 totals are shared destination-page activity rather than a clean V2-only audience split.',
      'The 2026-05-21 Fiber Driver-Fishtape Driver Act-On email supported the same product push with 9.2K sends and 1.7K clicks.',
    ],
    cannotClaim: [
      'A clean GA4 audience split between telecom-category visitors and the V2/utility-audience visitors; GA4 sessions are landing-page/product-page totals for the shared destination set.',
      'That Air Boost or June V2 Air Boost performance is part of this report; those are separate products/campaigns.',
      'Total company sales lift or distributor/offline revenue impact.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Use this as a separate V2 utility-audience paid-media read, not as a duplicate of the broader 05-04 Fiber Driver page.',
      'In the dashboard talk track, point to the V2 creative/ad rows first, then caveat that GA4 landing-page traffic is shared across the same destination pages.',
      'For future telecom-versus-utility audience tests, use unique campaign names or UTMs by audience/category so GA4 sessions, purchases, and revenue can be split as cleanly as the Meta ad rows.',
      'Keep this V2 Fishtape Driver report separate from Air Boost and June Air Boost V2 reporting; Air Boost is a different product story.',
      'Ask Bob to validate whether the V2 tracked conversions and two ad-attributed online purchases translated into qualified utility/distributor conversations.',
    ],
    caveats: [
      'The source warehouse campaign row is named [LEAD] 05-04: Fiber Driver V1: FISHTAPE DRIVER; this V2 report filters the underlying Jameson Meta ad rows where ad_name contains V2 because the same naming convention was reused for multiple audience/category variants.',
      'Paid metrics are ad-name-level Meta totals, not the campaign-level spartaco_master_products total, so they are intentionally lower than the full 05-04 Fiber Driver/FISHTAPE DRIVER page.',
      'GA4 landing-page and product-page metrics cannot be audience-split from the available warehouse fields; this page shows the shared Fiber Driver/Fish Tape Driver destination performance for the campaign period.',
      'The telecom-category/audience read should remain a separate saved page; this page is the V2/utility-audience creative read.',
      'Air Boost, Fiber Driver with Air Boost V2, and June 06-01 rows are excluded from this report.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Fiber Driver-Fishtape Driver', 'Fish Tape into a Faster System', 'Fishtape Driver'],
  },
  {
    slug: 'jameson-fiber-driver-air-boost-awareness-2026-06-02',
    brand: 'Jameson',
    product: 'Air Boost',
    parentProduct: 'Fiber Drivers',
    campaignGroupName: 'Jameson Fiber Driver with Air Boost — Jun 2026',
    campaignNames: [
      '[LEAD] 06-01: Fiber Driver- Fiber Driver with Air Boost',
      '[SALES] Performance Max | 06-01: Fiber Driver- Fiber Driver with Air Boost',
    ],
    sourceMediumPagePaths: [
      '/lp/jameson-fiber-driver-fiber-driver-w-airboost',
    ],
    campaignStart: '2026-06-02',
    campaignEnd: '2026-06-26',
    beforeStart: '2026-05-05',
    beforeEnd: '2026-06-01',
    afterStart: '2026-06-27',
    afterEnd: '2026-07-24',
    status: 'Draft',
    executiveSummary:
      'The Jameson Fiber Driver with Air Boost June campaign ran from 2026-06-02 through 2026-06-26 across Meta and Google/PMax rows in the dashboard warehouse. Excluding separate V2 rows, the campaign generated 57.1K paid impressions, 2.3K paid clicks, 133 tracked conversions, 4 ad-attributed purchases, and $2.7K in ad-attributed revenue. GA4 reporting is intentionally scoped to the clean campaign page only (/lp/jameson-fiber-driver-fiber-driver-w-airboost), which shows 999 sessions, 428 engaged sessions, 10 GA4 purchases, and $2.6K in GA4 revenue during the campaign window. Product category pages are excluded because they are too broad to represent ad-driven before/after performance, especially for Google/PMax. The after-period is intentionally shown as an incomplete future/early read until 2026-07-24 fills out.',
    canClaim: [
      'The non-V2 Air Boost campaign ran in the warehouse from 2026-06-02 through 2026-06-26.',
      'The campaign combined Meta website/lead activity with a Google/PMax sales layer.',
      'The campaign produced tracked conversions plus ad-attributed purchases and revenue in the paid data.',
      'The campaign page generated 999 GA4 sessions, 428 engaged sessions, 10 GA4 purchases, and $2.6K in GA4 revenue during the campaign window.',
      'Two product-specific Act-On emails supported the campaign on 2026-06-16.',
      'V2 rows are excluded from this report so the page stays scoped to the original 06-01 Air Boost flight.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'That broad product category pages represent ad-driven before/after performance; those pages are intentionally excluded from the GA4 story because they are too broad, especially for Google/PMax.',
      'A complete 4-week post-campaign read until the after window reaches 2026-07-24.',
      'That V2 performance is part of this report; V2 should be handled separately.',
    ],
    recommendations: [
      'Tell this as an efficient paid reach/conversion, campaign-page, and email-support story while keeping Google/PMax category-page ambiguity out of the before/after narrative.',
      'Keep the original Air Boost and V2 flights separate in reporting because both appear in June with overlapping names and dates.',
      'Use CPL and ROAS together for the next-run read: Meta generated most conversion volume while Google/PMax carried the stronger sales/revenue signal.',
      'Before the next Air Boost run, tighten URL and UTM routing so paid clicks reconcile more clearly to the intended Air Boost campaign page in GA4.',
    ],
    caveats: [
      'The actual warehouse rows begin on 2026-06-02 even though the campaign naming uses 06-01.',
      'This wrap-up includes only [LEAD] 06-01: Fiber Driver- Fiber Driver with Air Boost and [SALES] Performance Max | 06-01: Fiber Driver- Fiber Driver with Air Boost. V2 rows are excluded.',
      'GA4 landing-page reporting is scoped only to /lp/jameson-fiber-driver-fiber-driver-w-airboost. Broader category pages such as /fiber-installation and /product-category/fiber-installation are intentionally excluded because they are too broad to prove ad-driven before/after performance.',
      'The after window is 2026-06-27 to 2026-07-24, but the full 4-week post-period is not yet available as of the build date, so early after-period metrics should not be overinterpreted.',
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Fiber Driver w/Air Boost', 'Air Boost-A Version', 'Air Boost-B Version'],
  },
  {
    slug: 'jameson-fiber-driver-air-boost-2026-02-24',
    brand: 'Jameson',
    product: 'Air Boost',
    parentProduct: 'Fiber Drivers',
    campaignGroupName: 'Jameson Fiber Driver + Air Boost — Feb/Mar 2026',
    campaignNames: [
      '[LEAD] 02-23: Jameson Fiber Driver + Air Boost',
      '[SALES] Performance Max | 02-23: Jameson Fiber Driver + Air Boost',
    ],
    sourceMediumPagePaths: [
      '/fiber-installation',
      '/product-category/fiber-installation',
      '/fiber-blowing',
    ],
    sourceMediumScopedPageRules: [
      {
        pagePath: '/fiber-installation/',
        sources: ['google'],
        mediums: ['cpc'],
        start: '2026-02-24',
        end: '2026-03-20',
      },
      {
        pagePath: '/products',
        sources: ['google'],
        mediums: ['cpc'],
        start: '2026-02-24',
        end: '2026-03-20',
      },
      {
        pagePath: '/contact',
        sources: ['google'],
        mediums: ['cpc'],
        start: '2026-02-24',
        end: '2026-03-20',
      },
      {
        pagePath: '/fish-tapes-fish-rods',
        sources: ['google'],
        mediums: ['cpc'],
        start: '2026-02-24',
        end: '2026-03-20',
      },
      {
        pagePath: '/where-to-buy',
        sources: ['google'],
        mediums: ['cpc'],
        start: '2026-02-24',
        end: '2026-03-20',
      },
    ],
    campaignStart: '2026-02-24',
    campaignEnd: '2026-03-20',
    beforeStart: '2026-01-27',
    beforeEnd: '2026-02-23',
    afterStart: '2026-03-21',
    afterEnd: '2026-04-17',
    status: 'Draft',
    executiveSummary:
      'The Jameson Fiber Driver + Air Boost campaign drove a clear campaign-period lift in website traffic and tracked sales/conversions. The campaign generated 204K+ paid impressions, 3.96K paid clicks, 277 tracked conversions, 6 ad-attributed purchases, $2.0K in ad-attributed revenue, 785 scoped landing-page sessions, 469 engaged sessions, 8 GA4 purchases, and one product-specific Act-On email with 3.2K sends and 82 clicks. This wrap-up is limited to digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, social, and online sales.',
    canClaim: [
      'The campaign drove a clear increase in scoped Fiber Installation and Google Ads destination-page sessions during the campaign period.',
      'Google PMax produced the strongest on-site traffic and ecommerce signal, including GA4 purchases/revenue on the scoped landing-page set.',
      'Meta lead/conversion ads added low-cost tracked conversion volume alongside the Google sales campaign.',
      'The Act-On email supported the launch with a product-specific Fiber Driver + Air Boost touchpoint.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Lead quality, closed-won sales, or distributor follow-up outcomes without Bob’s offline/sales feedback.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as a sales-oriented digital campaign: PMax drove high-intent website traffic and purchases, while Meta added conversion volume at lower CPL.',
      'Keep Fiber Driver/Air Boost landing-page URLs, campaign names, and product taxonomy aligned so future Air Boost reporting does not mix with broader Fiber Driver traffic.',
      'Ask Bob to validate whether the website purchases and tracked conversions translated into qualified distributor or sales conversations.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 and ad platforms are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'The Meta campaign rows appear twice in the source warehouse under duplicate campaign names; this wrap-up intentionally uses the dated 02-23 Meta campaign name plus Google PMax to avoid double counting.',
      'Composio/Google Ads landing-page QA confirmed that most Google PMax clicks landed on /fiber-installation, with smaller click volumes to /products, /contact, /fish-tapes-fish-rods, and /where-to-buy; those secondary Google/CPC destination pages are included only during the campaign window.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['Fiber Driver + Air Boost', 'Fiber Driver', 'Air Boost'],
  },
  {
    slug: 'huskie-60-100-ton-presses-2026-02-03',
    brand: 'Huskie',
    product: 'Huskie 60-100 Ton Presses',
    parentProduct: 'Huskie 60-100 Ton Presses',
    campaignGroupName: 'Huskie 60-100 Ton Presses — Feb 2026',
    campaignNames: [
      '[LEAD] Huskie | 02-02: Huskie 60-100 Ton Presses',
      '[LEAD] P.Max | 02-02: Huskie 60-100 Ton Presse',
    ],
    sourceMediumPagePaths: [
      '/huskie-60-100-ton-compression-tools',
      '/huskie-60-100-ton-compression-tools/undefined',
    ],
    campaignStart: '2026-02-03',
    campaignEnd: '2026-02-27',
    beforeStart: '2026-01-06',
    beforeEnd: '2026-02-02',
    afterStart: '2026-02-28',
    afterEnd: '2026-03-27',
    status: 'Draft',
    executiveSummary:
      'The Huskie 60-100 Ton Presses campaign created a clear lift in campaign landing-page activity and product-specific lead activity while marketing was live. The campaign generated 91K+ paid impressions, 1.1K+ paid clicks, 13 tracked leads/conversions, 661 campaign landing-page GA4 sessions, 291 engaged sessions, and one product-specific Act-On email with 7.2K+ sends during the campaign window. This wrap-up is intentionally limited to the digital data EIC has available: ads, GA4 campaign landing-page traffic, Act-On, social, and online sales. The story is marketing-driven awareness, traffic, engagement, and lead activity — not offline/distributor sales.',
    canClaim: [
      'Paid media created measurable awareness, traffic, and tracked lead activity while the campaign was live.',
      'Campaign landing-page sessions and engaged sessions increased sharply during the campaign period versus the before and after windows.',
      'Google/on-site activity drove a meaningful share of the tracked lead volume, supporting the higher-intent lead quality story.',
      'Act-On email added a measurable owned-channel touchpoint for the product campaign.',
      'Campaign landing-page traffic dropped after the campaign window, which supports the “marketing on = more activity” story.',
    ],
    cannotClaim: [
      'Total company sales lift or distributor/offline revenue impact.',
      'True end-to-end ROAS across all Spartaco sales channels.',
      'Offline sales causation; this report only includes the digital sources currently available.',
    ],
    recommendations: [
      'Use this page as the presentation-ready source of truth instead of manually changing Product Performance filters.',
      'Tell the story as a higher-intent lead-generation campaign: paid reach, site traffic, engaged sessions, tracked leads, and email support.',
      'Continue separating Facebook lead ads from Google/on-site actions because Meta is cheaper while website/Google leads may signal higher intent.',
      'For future Huskie campaigns, keep Monday item names, ad campaign names, email names, and landing-page URLs aligned so product attribution stays automatic.',
    ],
    caveats: [
      'Online purchases/revenue in GA4 are not the same as total Spartaco sales.',
      'The current report does not include offline/distributor sales because that data is not available in the dashboard warehouse.',
      'Paid leads/conversions are platform-reported conversions; quality must be validated downstream in sales/CRM follow-up.',
      'Act-On creative previews/links are not currently stored in the warehouse; the email deep dive shows subject-line context and performance instead.',
    ],
    emailSearchTerms: ['60-100 Ton Presses', '60T/100T', 'Hydraulic Crimping Presses', 'crimping presses', 'compression tools'],
  },
  {
    slug: 'jameson-tree-tools-added-value-kit-2026-06-10',
    brand: 'Jameson',
    product: 'Long Handled Tools',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson Tree Tools, Added Value Kit | Jun 10-Jun 24, 2026',
    campaignNames: ['06-08: Tree Tools-Added Value Kit'],
    sourceMediumPagePaths: ['/lp/jameson-value-added-tree-care-tools'],
    campaignStart: '2026-06-10',
    campaignEnd: '2026-06-24',
    beforeStart: '2026-05-13',
    beforeEnd: '2026-06-09',
    afterStart: '2026-06-25',
    afterEnd: '2026-07-22',
    status: 'Draft',
    executiveSummary:
      'This saved wrap-up covers the separate June 2026 Tree Tools Added Value Kit flight. The source-backed Act-On sequence reached 24,390 recipients and generated 330 clicks across Arborist, Telecom, Utility, and Jameson distributor audiences. The dedicated landing page recorded 64 sessions and 29 engaged sessions during the flight, compared with 6 sessions before and 16 after. No matching paid campaign rows were found under the 06-08 label, so paid reach, leads, and revenue intentionally remain zero.',
    canClaim: [
      'The June flight delivered a source-backed four-email Tree Tools sequence across distinct customer audiences.',
      'The report preserves the June run separately from the March/April Added Value Kit report.',
      'Landing-page activity is limited to the dedicated Jameson value-added tree-care page.',
    ],
    cannotClaim: [
      'Paid-media reach, leads, CPL, or ROAS for this flight because no matching 06-08 paid rows are present.',
      'Offline distributor sales or total company revenue impact.',
      'Performance from the earlier March/April Added Value Kit campaign.',
    ],
    recommendations: [
      'Use the audience-level email results to identify which Tree Tools segment showed the strongest engagement.',
      'Require a unique shared campaign identifier across Monday, Act-On, ads, and the landing page for future flights.',
      'Keep this June report separate from the March/April report in the wrap-up selector.',
    ],
    caveats: [
      'The Post Mortem queue labels this item 06-08, while the first source-backed email send is June 10 and the final send is June 24.',
      'The paid warehouse contains no campaign row matching this Added Value Kit flight; paid metrics intentionally remain zero.',
      'Online purchases and GA4 revenue are not the same as total Spartaco or distributor sales.',
    ],
    emailSearchTerms: ['06-08: Tree Tools-Added Value Kit', '06-08:Tree Tools- Added Value Kit', '06-08:Tree Tools-Added Value Kit'],
  },
  {
    slug: 'jameson-abm-tree-tools-arborists-2026-06-15',
    brand: 'Jameson',
    product: 'Long Handled Tools',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson ABM Tree Tools, Arborists | Jun 15-Jul 17, 2026',
    campaignNames: ['[LEAD] Performance Max | 06-08: ABM Tree Tools'],
    sourceMediumPagePaths: ['/lp/tree-care-tools-abm-arborist'],
    campaignStart: '2026-06-15',
    campaignEnd: '2026-07-17',
    beforeStart: '2026-05-18',
    beforeEnd: '2026-06-14',
    afterStart: '2026-07-18',
    afterEnd: '2026-08-14',
    status: 'Draft',
    executiveSummary:
      'This wrap-up isolates the June/July 2026 Arborist distributor ABM flight using the exact Google PMax campaign and dedicated Arborist landing page. The campaign generated 35,473 paid impressions, 608 clicks, 1 tracked conversion, 681 landing-page sessions, and 197 engaged sessions. The named-account Act-On send reached 137 recipients. It is a separate run from the other Tree Tools campaigns.',
    canClaim: [
      'The report measures the exact 06-08 ABM Tree Tools PMax row and dedicated Arborist landing page.',
      'The campaign and comparison windows match the completed Monday deployment dates.',
      'The campaign included a small, distributor-specific Act-On send for Arborists.',
    ],
    cannotClaim: [
      'Results from Line Clearance, Heritage, SiteOne, or broad Tree Tools pages.',
      'Offline distributor orders or true end-to-end sales impact.',
      'Meta performance when no separate Arborist Meta campaign row exists in the warehouse.',
    ],
    recommendations: [
      'Evaluate the PMax traffic and landing-page engagement as a distributor ABM program, not a mass-market lead campaign.',
      'Use unique campaign names for each ABM distributor segment so paid reporting does not rely on landing-page inference.',
      'Have the sales team add distributor response and order context to the digital results.',
    ],
    caveats: [
      'The Monday item prefix is 06-08, while the completed deployment window is June 15 through July 17.',
      'The paid warehouse maps the campaign to Other, so this saved report uses the exact campaign name and landing page.',
      'Online activity does not include offline distributor sales.',
    ],
    emailSearchTerms: ['06-15: ABM Tree Tools - Arborists'],
  },
  {
    slug: 'huskie-battery-tools-sla-725y-2026-06-23',
    brand: 'Huskie',
    product: 'Battery Tools: SLA 725',
    parentProduct: 'Battery Tools: SLA 725',
    campaignGroupName: 'Huskie Battery Tools, SLA-725Y | Jun 23-Jul 24, 2026',
    campaignNames: [
      '[LEAD] P.Max | 06-22: Huskie Bettery Tools-SLA-725Y',
      '[LEAD] Huskie | 06-22: Huskie Bettery Tools-SLA-725Y',
    ],
    sourceMediumPagePaths: ['/lp/sla-725y', '/huskie-sla-725y-campaign'],
    campaignStart: '2026-06-23',
    campaignEnd: '2026-07-24',
    beforeStart: '2026-05-26',
    beforeEnd: '2026-06-22',
    afterStart: '2026-07-25',
    afterEnd: '2026-08-21',
    status: 'Draft',
    executiveSummary:
      'This saved wrap-up covers the separate June/July 2026 SLA-725Y campaign across Google PMax, Meta lead ads, the dedicated SLA landing pages, Act-On email, and available social activity. The flight generated 183,087 paid impressions, 3,003 clicks, 303 tracked leads/conversions, 714 scoped sessions, and 271 engaged sessions. Two SLA-725Y emails reached 7,621 recipients and generated 374 clicks. It does not replace the March/April report.',
    canClaim: [
      'The campaign used both Google PMax and native Meta lead-generation activity.',
      'Two source-backed SLA-725Y emails supported the campaign launch.',
      'The report preserves a distinct before, during, and after view for the June/July flight.',
    ],
    cannotClaim: [
      'Performance from the earlier March/April SLA-725 campaign.',
      'Lead quality, closed sales, or offline distributor revenue without CRM feedback.',
      'True end-to-end ROAS across every Spartaco sales channel.',
    ],
    recommendations: [
      'Compare Meta lead volume and CPL with Google on-site conversion efficiency.',
      'Review lead quality by channel before deciding the next SLA-725Y budget split.',
      'Keep the run dates visible so this flight is not confused with the earlier SLA campaign.',
    ],
    caveats: [
      'The warehouse campaign names contain the source typo Bettery; those exact names are retained for accurate matching.',
      'Meta destinations are fb.me lead forms, while Google and GA4 reflect website activity.',
      'Platform-reported leads require downstream sales validation.',
    ],
    emailSearchTerms: ['06-22: Huskie Battery Tools - SLA 725', '06-22: Huskie Battery Tools - SLA725Y'],
  },
  {
    slug: 'jameson-abm-tree-tools-line-clearance-russo-2026-07-01',
    brand: 'Jameson',
    product: 'Long Handled Tools',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson ABM Tree Tools, Line Clearance/Russo | Jul 1-Jul 31, 2026',
    campaignNames: ['06-29: ABM Tree Tools-Line Clearance-Russo'],
    sourceMediumPagePaths: ['/lp/abm-tree-tools-line-clearance-russo'],
    campaignStart: '2026-07-01',
    campaignEnd: '2026-07-31',
    beforeStart: '2026-06-03',
    beforeEnd: '2026-06-30',
    afterStart: '2026-08-01',
    afterEnd: '2026-08-28',
    status: 'Draft',
    executiveSummary:
      'This wrap-up isolates the July 2026 Line Clearance/Russo ABM flight using the dedicated landing page and distributor-specific Act-On send. The campaign page recorded 9 sessions and 1 engaged session during the flight, while the named-account email reached 15 recipients and generated 1 click. No exact paid campaign row is present under the Monday label, so paid metrics remain source-truth zero instead of borrowing another Tree Tools flight.',
    canClaim: [
      'The report measures the dedicated Russo landing page and source-backed distributor email.',
      'The completed Monday window is preserved from July 1 through July 31.',
      'The report remains separate from Arborist and Landscaper ABM activity.',
    ],
    cannotClaim: [
      'Paid impressions, leads, CPL, or ROAS without a matching paid warehouse row.',
      'Heritage, SiteOne, Arborist, or broad Tree Tools performance.',
      'Offline Russo or distributor sales outcomes.',
    ],
    recommendations: [
      'Use landing-page and email engagement as the available digital readout for this ABM flight.',
      'Backfill the missing paid campaign identifier if the media ran under a differently named campaign.',
      'Add distributor sales feedback before making a commercial-impact claim.',
    ],
    caveats: [
      'Monday confirms the flight, but the paid warehouse has no exact campaign-name match for Line Clearance/Russo.',
      'The Act-On send reached a very small named-account audience, so percentage rates should be read with the raw counts.',
      'Online activity does not include offline distributor sales.',
    ],
    emailSearchTerms: ['06-29: ABM Tree Tools-Line Clearance-Russo'],
  },
  {
    slug: 'jameson-abm-tree-tools-heritage-landscapers-2026-07-07',
    brand: 'Jameson',
    product: 'Long Handled Tools',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson ABM Tree Tools, Heritage Landscapers | Jul 7-Aug 7, 2026',
    campaignNames: ['[RETARGET] 07-06: ABM Tree Tools - Landscaper'],
    paidMetricsSource: 'meta_ad_filter',
    metaAdNameIncludes: ['Heritage'],
    sourceMediumPagePaths: ['/lp/tree-care-tools-abm-heritage-landscapers'],
    campaignStart: '2026-07-07',
    campaignEnd: '2026-08-07',
    beforeStart: '2026-06-09',
    beforeEnd: '2026-07-06',
    afterStart: '2026-08-08',
    afterEnd: '2026-09-04',
    status: 'Draft',
    executiveSummary:
      'This wrap-up separates Heritage Landscapers from the shared July/August Landscaper retargeting campaign by filtering the Heritage ad names and dedicated landing page. Heritage generated 987 paid impressions, 6 clicks, 53 landing-page sessions, and 16 engaged sessions, with no tracked paid leads. The named-account email reached 64 recipients and generated 8 clicks. SiteOne activity is excluded.',
    canClaim: [
      'Paid metrics and creative are filtered to Heritage-specific ads inside the shared campaign.',
      'GA4 activity is limited to the dedicated Heritage landing page.',
      'The Heritage-specific Act-On send is shown separately from SiteOne.',
    ],
    cannotClaim: [
      'SiteOne paid or landing-page performance.',
      'A large paid lead-generation result; the retargeting source rows show awareness traffic with no tracked leads.',
      'Offline distributor orders or true end-to-end ROAS.',
    ],
    recommendations: [
      'Read the campaign as a narrow named-distributor awareness and retargeting program.',
      'Keep Heritage-specific naming and UTMs in future campaigns so paid and GA4 can reconcile at the same audience grain.',
      'Add distributor response and order context to the digital delivery metrics.',
    ],
    caveats: [
      'The shared Meta campaign started recording Heritage delivery on July 23, after the July 7 Monday start date.',
      'Paid metrics are Heritage-specific, while GA4 is separated by the dedicated landing page rather than ad-level UTMs.',
      'The audience is intentionally small, so raw counts are more meaningful than percentage rates alone.',
    ],
    emailSearchTerms: ['07-06: ABM Tree Tools-Heritage Landscapers'],
  },
  {
    slug: 'jameson-abm-tree-tools-siteone-landscapers-2026-07-07',
    brand: 'Jameson',
    product: 'Long Handled Tools',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson ABM Tree Tools, SiteOne Landscapers | Jul 7-Aug 7, 2026',
    campaignNames: ['[RETARGET] 07-06: ABM Tree Tools - Landscaper'],
    paidMetricsSource: 'meta_ad_filter',
    metaAdNameIncludes: ['SiteOne'],
    sourceMediumPagePaths: ['/lp/tree-care-tools-abm-siteone-landscapers'],
    campaignStart: '2026-07-07',
    campaignEnd: '2026-08-07',
    beforeStart: '2026-06-09',
    beforeEnd: '2026-07-06',
    afterStart: '2026-08-08',
    afterEnd: '2026-09-04',
    status: 'Draft',
    executiveSummary:
      'This wrap-up separates SiteOne Landscapers from the shared July/August Landscaper retargeting campaign by filtering the SiteOne ad names and dedicated landing page. SiteOne generated 8,265 paid impressions, 69 clicks, 51 landing-page sessions, and 18 engaged sessions, with no tracked paid leads. The named-account email reached 114 recipients and generated 1 click. Heritage activity is excluded.',
    canClaim: [
      'Paid metrics and creative are filtered to SiteOne-specific ads inside the shared campaign.',
      'GA4 activity is limited to the dedicated SiteOne landing page.',
      'The SiteOne-specific Act-On send is shown independently from Heritage.',
    ],
    cannotClaim: [
      'Heritage paid or landing-page performance.',
      'A large paid lead-generation result; the retargeting source rows show awareness traffic with no tracked leads.',
      'Offline distributor orders or true end-to-end ROAS.',
    ],
    recommendations: [
      'Read the campaign as a narrow named-distributor awareness and retargeting program.',
      'Preserve SiteOne-specific naming and UTMs in future campaigns.',
      'Add distributor response and order context before making a business-impact claim.',
    ],
    caveats: [
      'The shared Meta campaign started recording SiteOne delivery on July 23, after the July 7 Monday start date.',
      'Paid metrics are SiteOne-specific, while GA4 is separated by the dedicated landing page rather than ad-level UTMs.',
      'The audience is intentionally small, so raw counts are more meaningful than percentage rates alone.',
    ],
    emailSearchTerms: ['07-06: ABM Tree Tools-SiteOne Landscapers'],
  },
  {
    slug: 'jameson-tree-tools-telecom-2026-07-16',
    brand: 'Jameson',
    product: 'JE-Series Vegetation Management Kit',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson Tree Tools, Telecom | Jul 16-Aug 14, 2026',
    campaignNames: [
      '[LEAD] Performance Max | 07-13: Tree Tools - Telecom',
      '[LEAD] 07-13: Tree Tools- Telecom',
      '[WEBSITE LEAD] 07-13: Tree Tools- Telecom',
    ],
    sourceMediumPagePaths: ['/lp/jameson-tree-tools-telecom'],
    campaignStart: '2026-07-16',
    campaignEnd: '2026-08-14',
    beforeStart: '2026-06-18',
    beforeEnd: '2026-07-15',
    afterStart: '2026-08-15',
    afterEnd: '2026-09-11',
    status: 'Draft',
    executiveSummary:
      'This wrap-up covers the July/August 2026 Tree Tools Telecom flight across Google PMax, the initial Meta lead-form phase, and the later Meta website-lead phase. The campaign generated 81,442 paid impressions, 1,774 clicks, 167 tracked leads/conversions, 412 landing-page sessions, and 256 engaged sessions. The supporting Act-On email reached 6,701 recipients and generated 74 clicks. Both Meta phases are retained without double counting.',
    canClaim: [
      'The report includes the full Google, Meta lead-form, and later website-lead campaign sequence.',
      'The dedicated Telecom landing page keeps website activity separate from broad Tree Tools traffic.',
      'The source data shows the operational transition from native lead forms to website lead capture during the run.',
    ],
    cannotClaim: [
      'That every Meta lead had equal intent across the lead-form and website phases.',
      'Results from unrelated Tree Tools, Rodders, or distributor ABM campaigns.',
      'Closed sales or offline revenue without CRM confirmation.',
    ],
    recommendations: [
      'Compare lead volume and CPL before and after the August 11 website-lead transition.',
      'Use landing-page engagement and downstream lead quality together when judging the website phase.',
      'Keep future phase changes under explicit campaign names and UTMs.',
    ],
    caveats: [
      'The completed Monday window begins July 16 even though the item prefix is 07-13.',
      'The Meta campaign changed from fb.me lead forms to website destinations on August 11.',
      'Platform conversions and online activity do not establish offline sales impact.',
    ],
    emailSearchTerms: ['07-13: Tree Tools - Telecom'],
  },
  {
    slug: 'ronin-material-lifting-2026-07-14',
    brand: 'Ronin',
    product: 'Material Lifting',
    parentProduct: 'Material Lifting',
    campaignGroupName: 'Ronin Material Lifting | Jul 14-Aug 14, 2026',
    campaignNames: [
      '[LEAD] 07-13: Ronin Material Lifting',
      '[SALES] 07-13: Ronin Material Lifting',
      '[WEBSITE LEAD] 07-13: Ronin Material Lifting',
    ],
    sourceMediumPagePaths: ['/lp/ronin-material-lifting'],
    campaignStart: '2026-07-14',
    campaignEnd: '2026-08-14',
    beforeStart: '2026-06-16',
    beforeEnd: '2026-07-13',
    afterStart: '2026-08-15',
    afterEnd: '2026-09-11',
    status: 'Draft',
    executiveSummary:
      'This saved wrap-up covers the separate July/August 2026 Ronin Material Lifting run across Lead, Sales, and the late Website Lead phase. The flight generated 253,267 paid impressions, 7,881 clicks, 304 tracked leads/conversions, 1,133 landing-page sessions, and 506 engaged sessions. The product email reached 16,693 recipients and generated 300 clicks. No ad-attributed purchases or revenue were recorded. The April/May report remains unchanged.',
    canClaim: [
      'The report preserves the full Lead, Sales, and Website Lead source rows for the July/August run.',
      'The dedicated newer Ronin landing page separates this flight from the April/May campaign.',
      'The campaign had a large product-specific Act-On send during the flight.',
    ],
    cannotClaim: [
      'Performance from the April/May Ronin Material Lifting campaign.',
      'Offline equipment sales, service revenue, or distributor impact.',
      'True end-to-end ROAS beyond the digital revenue captured in the ad platforms and GA4.',
    ],
    recommendations: [
      'Compare CPL and ad-attributed ROAS across the Lead and Sales campaign rows.',
      'Review the August 11 website-lead transition alongside lead quality and landing-page engagement.',
      'Keep the new landing-page and campaign naming convention for future Ronin flights.',
    ],
    caveats: [
      'Lead rows stop on August 11 while Sales and Website Lead rows continue through the August 14 Monday end date.',
      'The late Website Lead phase should not be interpreted as a full-window website campaign.',
      'Online purchases and platform revenue do not include offline Ronin sales.',
    ],
    emailSearchTerms: ['07-13: Ronin Material Lifting'],
  },
  {
    slug: 'huskie-hero-evs-rounding-jaw-2026-07-28',
    brand: 'Huskie',
    product: 'EVS Rounding Jaw',
    parentProduct: 'Cut/Crimp Tools',
    campaignGroupName: 'Huskie HERO EVS Rounding Jaw | Jul 28-Aug 28, 2026',
    campaignNames: [
      '07-27: Battery Powered Tools HERO EVS Rounding Jaw - EVS-RRJAW',
      '[WEBSITE LEAD] 07-27: Battery Powered Tools HERO EVS Rounding Jaw - EVS-RRJAW',
    ],
    sourceMediumPagePaths: ['/lp/huskie_evs-rounding-jaw-battery-powered-tool'],
    campaignStart: '2026-07-28',
    campaignEnd: '2026-08-28',
    beforeStart: '2026-06-30',
    beforeEnd: '2026-07-27',
    afterStart: '2026-08-29',
    afterEnd: '2026-09-25',
    status: 'Ready for Review',
    executiveSummary:
      'This report combines the full HERO EVS Rounding Jaw flight across Google, the initial Meta native-lead phase, the later Meta website-lead phase, the dedicated landing page, two Act-On audience sends, and product-aligned social activity. The source-backed paid flight generated 212,020 impressions, 5,341 clicks, $3,406.99 in spend, and 170 tracked leads/conversions. The landing page recorded 1,547 sessions and 657 engaged sessions. Email reached 15,032 recipients and generated 614 clicks, while exact EVS social rows added 6,032 impressions and 170 interactions during the flight. The report keeps the full awareness, trust, and social story together while preserving the channel and phase distinctions.',
    canClaim: [
      'The report includes the exact Google campaign plus both Meta phases under the 07-27 HERO EVS Rounding Jaw naming.',
      'The dedicated EVS Rounding Jaw campaign page anchors the before, during, and after website comparison.',
      'Two product-specific Act-On sends and the EVS Rounding Jaw social bucket are included in the same campaign report.',
    ],
    cannotClaim: [
      'Closed sales, distributor orders, or offline revenue without CRM and sales feedback.',
      'True end-to-end ROAS because the campaign rows record no ad-attributed purchase revenue.',
      'That native Meta leads and later website leads have equal intent or qualification.',
    ],
    recommendations: [
      'Compare lead quality from the initial native-form phase with the later website-lead phase before choosing the next conversion path.',
      'Preserve the dedicated landing page and product naming so future paid, email, website, and social activity continue to reconcile.',
      'Use the ad and social creative views together when selecting the next Rounding Jaw message and format.',
    ],
    caveats: [
      'A direct native-platform reconciliation confirmed exact parity for EVS paid impressions, clicks, spend, and lead results across Google Ads and both Meta campaigns.',
      'Google delivery continues through the August 28 Monday end date, while the exact product mapping changes to Other on August 27 and 28; exact campaign-name matching keeps those rows in scope.',
      'Meta changed from fb.me native lead forms to the dedicated website on August 11, so the combined lead total spans two conversion experiences.',
      'Social reporting uses the source product mapping and does not prove assisted conversion or offline sales.',
      'Creative image URLs can expire; stable Meta Ads Library preview links remain the source for creative verification.',
    ],
    emailSearchTerms: ['07-27: EVS Rounding Jaw', 'EVS Rounding Jaw'],
    socialProductNames: ['EVS Rounding Jaw'],
  },
  {
    slug: 'huskie-hero-sla-cutters-2026-08-04',
    brand: 'Huskie',
    product: 'Battery Tools: SLA 725',
    parentProduct: 'Battery Tools: SLA 725',
    campaignGroupName: 'Huskie HERO SLA Cutters | Aug 4-Sep 1, 2026',
    campaignNames: [
      '08-03: Battery-Powered Tools HERO-SLA Cutters',
      '08-03: Battery-Powered Tools HERO-SLA',
      '[WEBSITE LEAD] 08-03: Battery-Powered Tools HERO-SLA',
    ],
    sourceMediumPagePaths: ['/lp/new-cutting-tools'],
    campaignStart: '2026-08-04',
    campaignEnd: '2026-09-01',
    beforeStart: '2026-07-07',
    beforeEnd: '2026-08-03',
    afterStart: '2026-09-02',
    afterEnd: '2026-09-29',
    status: 'Ready for Review',
    executiveSummary:
      'This report combines the HERO SLA Cutters launch across Google, Meta website conversion activity, the dedicated New Cutting Tools landing page, the product email, and SLA product-aligned social activity. The flight generated 176,468 paid impressions, 4,049 clicks, $2,572.90 in spend, and 81 tracked leads/conversions. The landing page recorded 3,376 sessions and 1,783 engaged sessions. The email reached 7,835 recipients and generated 1,333 clicks, while exact SLA social rows added 911 impressions and 3 interactions during the flight. All static, video, prospecting, and retargeting creative remains in one report, separate from the earlier SLA-725 and SLA-725Y flights.',
    canClaim: [
      'The exact 08-03 Google and Meta campaign rows are combined without borrowing the later 09-07 SLA-725 campaign.',
      'Meta creative and destination evidence confirms the 4 New Cutters, Right Cutter, One Lineup, and retargeting variants drove to the New Cutting Tools landing page.',
      'The product email and available SLA social activity are included alongside paid and website performance.',
    ],
    cannotClaim: [
      'Performance from the June and July SLA-725Y flight or the separate September SLA-725 campaign.',
      'Closed sales, distributor orders, or offline revenue without downstream sales validation.',
      'True end-to-end ROAS because the included campaign rows record no paid revenue.',
    ],
    recommendations: [
      'Use lead quality and landing-page engagement to compare the 4 New Cutters static against the lighter-delivery Right Cutter and One Lineup variants.',
      'Keep future SLA launch names distinct from evergreen SLA-725 campaigns in every source.',
      'Carry the best paid, email, and social message into the next cutter launch only after downstream lead review.',
    ],
    caveats: [
      'A direct Google Ads reconciliation reports 14.5 request-demo conversions because Google uses data-driven fractional attribution; the daily warehouse rows round this to 15, so the combined dashboard headline displays 81 rather than the native cross-platform total of 80.5.',
      'The source warehouse uses SLA 725 and Battery Tools: SLA 725 as the product taxonomy even though this campaign promotes the broader HERO SLA cutter lineup.',
      'The same /lp/new-cutting-tools page was used by an earlier campaign, so the before period is an existing baseline rather than a zero baseline.',
      'Rows dated August 27 through September 1 shift to Other product mapping; exact campaign-name matching keeps them in the paid report.',
      'Creative image URLs can expire; stable Meta Ads Library preview links remain the source for creative verification.',
    ],
    emailSearchTerms: ['08-03: HERO-SLA Cutters', 'HERO-SLA Cutters'],
    socialProductNames: ['Battery Tools: SLA 725'],
  },
  {
    slug: 'jameson-tree-tools-vegetation-management-2026-08-06',
    brand: 'Jameson',
    product: 'Tree Tools',
    parentProduct: 'Long Handled Tools',
    campaignGroupName: 'Jameson Tree Tools, Vegetation Management | Aug 6-Sep 4, 2026',
    campaignNames: [
      '[LEAD] Performance Max | 08-31: Tree Tools - Vegetation Management',
      '[LEAD] Performance Max | 08-31: Tree Tools - Vegetation Management - New Test',
      '[WEBSITE LEAD] 08-31: Tree Tools - Vegetation Management',
      '[WEBSITE LEAD] 08-31: Tree Tools - Vegetation Management - Interests',
    ],
    sourceMediumPagePaths: ['/lp/jameson_tree-tools-vegetation-management'],
    campaignStart: '2026-08-06',
    campaignEnd: '2026-09-04',
    beforeStart: '2026-07-09',
    beforeEnd: '2026-08-05',
    afterStart: '2026-09-05',
    afterEnd: '2026-10-02',
    status: 'Ready for Review',
    executiveSummary:
      'This report combines the August and September Vegetation Management flight across Google, both Meta audience campaigns, the dedicated landing page, the Vegetation Management email, and the source-mapped Tree Tools social activity. The flight generated 53,005 paid impressions, 1,274 clicks, $1,905.49 in spend, and 14 tracked leads/conversions. The landing page recorded 937 sessions and 448 engaged sessions. Email reached 22,803 recipients and generated 376 clicks, while Tree Tools social rows added 890 impressions and 23 interactions during the flight. All Awareness, Trust, V1, and V2 creative variants remain in one report, distinct from the July Tree Tools Telecom campaign.',
    canClaim: [
      'The report includes the exact base, Interests, and New Test campaign rows tied to the dedicated Vegetation Management landing page.',
      'Meta ad-level source data confirms Awareness, Trust, V1, and V2 variants across SayPrimer, owner and engineering, arborist, line-crew, broad-interest, and lookalike audiences.',
      'The campaign email and available Tree Tools social metrics are included in the same before, during, and after report.',
    ],
    cannotClaim: [
      'Performance from the July Tree Tools Telecom campaign, even though it shares the JE-Series product family.',
      'That every Tree Tools social interaction was caused by this campaign because source social rows do not store post captions.',
      'Offline sales or true end-to-end ROAS; a Meta lead-campaign row records one purchase and $229.93, but this report keeps that signal outside the Sales KPI until purchase attribution is validated.',
    ],
    recommendations: [
      'Compare Awareness and Trust delivery with V1 and V2 lead and purchase signals before choosing the next creative mix.',
      'Preserve Vegetation Management naming and the dedicated landing page across ads, email, social tagging, and analytics.',
      'Add post captions or campaign IDs to social ingestion so future reports can isolate Vegetation Management posts from the broader Tree Tools bucket.',
    ],
    caveats: [
      'Native Google Ads reports 38.992 total Conversions because that platform column combines 23 add-to-carts, 10.704655 checkout starts, and 5.287372 request-demo leads. This report intentionally uses only the request-demo lead action, rounded in the daily warehouse, plus 9 Meta leads for the 14-lead headline.',
      'Native Meta reports one purchase and $229.93 of purchase value. The Online sales scorecard remains landing-page GA4 only, and the purchase is disclosed separately rather than mixed into the lead KPI or presented as validated end-to-end ROAS.',
      'The Monday window begins August 6, while exact Vegetation Management paid rows begin August 17; paid metrics remain zero before source-backed delivery starts.',
      'Campaign names use an 08-31 label even though source-backed delivery begins earlier, and the New Test and Interests phases enter on August 24.',
      'The source taxonomy shifts paid rows from JE-Series Vegetation Management Kit to Other on August 27; exact campaign-name matching preserves the completed flight.',
      'Tree Tools social is product-aligned but not creative-specific because the social source does not store post captions.',
    ],
    emailSearchTerms: ['08-31:Tree Tools - Vegetation Management', 'Vegetation Management'],
    socialProductNames: ['Tree Tools'],
  },
  {
    slug: 'ronin-florida-power-light-abm-2026-09-07',
    brand: 'Ronin',
    product: 'Other',
    parentProduct: 'Other',
    campaignGroupName: 'Ronin Florida Power & Light ABM | Sep 7-Oct 2, 2026',
    campaignNames: [
      '[LEADS] 09-07: Florida Power & Light ABM',
      '[WEBSITE LEAD] 09-07: Florida Power & Light ABM',
      '[SALES] 09-07: Florida Power & Light ABM',
    ],
    sourceMediumPagePaths: ['/lp/fpl-ronin-promotion'],
    campaignStart: '2026-09-07',
    campaignEnd: '2026-10-02',
    beforeStart: '2026-08-10',
    beforeEnd: '2026-09-06',
    afterStart: '2026-10-03',
    afterEnd: '2026-10-30',
    status: 'Ready for Review',
    executiveSummary:
      'This report consolidates the Florida Power & Light ABM flight across Google Lead delivery, the initial Meta website-lead phase, the later Meta sales-objective phase, the dedicated FPL promotion page, and Ronin Ascenders social activity. The paid flight generated 124,669 impressions, 4,238 clicks, $2,402.27 in spend, and three Google-attributed request-demo conversions. The dedicated landing page recorded 1,257 sessions and 409 engaged sessions during the planned campaign window. Four Ascenders social posts added 276 impressions and 17 interactions. No paid-platform or scoped-page purchases or revenue were recorded, and no product-specific Act-On email was found.',
    canClaim: [
      'The exact Google Lead, Meta Website Lead, and Meta Sales campaign rows are consolidated without borrowing other Ronin campaigns.',
      'All Meta creative drove to the dedicated FPL promotion page and carried the FPL-approved message.',
      'The campaign produced strong click volume but only three tracked request-demo conversions, all attributed to Google.',
      'Available Ronin Ascenders social activity is included alongside the paid and landing-page story.',
    ],
    cannotClaim: [
      'Closed sales, offline orders, or account penetration within Florida Power & Light.',
      'That every Ascenders social interaction was caused by this ABM campaign because the social source is product-level rather than campaign-tagged.',
      'True end-to-end ROAS because no paid or scoped-page purchase revenue was recorded.',
      'That the Meta Sales phase generated purchase intent merely because it used a sales objective.',
    ],
    recommendations: [
      'Treat the high click volume and low tracked conversion count as a post-click and offer diagnostic, not as evidence that the ABM audience succeeded.',
      'Before reusing the campaign, align every channel to one primary website conversion and validate the form, confirmation state, and platform events end to end.',
      'Preserve the dedicated FPL landing page and campaign naming, but add CRM account and opportunity outcomes before making an ABM effectiveness claim.',
      'Tag future social posts and owned-channel support with the exact campaign identifier so their contribution can be isolated from general Ascenders activity.',
    ],
    caveats: [
      'The approved Monday flight ends October 2, while source-backed paid delivery ends October 1; October 2 remains in the campaign window with zero paid delivery.',
      'Meta changed from a Website Lead objective to a Sales objective on September 10, but neither phase recorded a lead or purchase in the reporting warehouse.',
      'Google recorded three request-demo conversions from $1,708.22 in spend; the combined campaign CPL is therefore materially higher than the broader portfolio benchmark.',
      'No product-specific Act-On email matched Florida Power & Light or FPL during the campaign window.',
      'Ascenders social rows are product-aligned but not campaign-tagged, so they are supporting context rather than deterministic campaign attribution.',
      'Creative image URLs can expire; stable Meta Ads Library preview links remain the source for creative verification.',
    ],
    emailSearchTerms: ['Florida Power & Light', 'FPL'],
    socialProductNames: ['Ascenders'],
  },
  {
    slug: 'jameson-rodders-hot-rodder-2026-07-22',
    brand: 'Jameson',
    product: 'Hot Rodder',
    parentProduct: 'Rodders',
    campaignGroupName: 'Jameson Rodders, Hot Rodder | Jul 22-Aug 21, 2026',
    campaignNames: [
      '[LEAD] Performance Max | 07-20: Rodders: Hot Rodder',
      '[LEAD] 07-20: Rodders: Hot Rodder',
      '[WEBSITE LEAD] 07-20: Rodders: Hot Rodder',
    ],
    sourceMediumPagePaths: [
      '/lp/jameson-hot-rodder',
      '/product/the-hot-rodder-duct-rod-and-duct-hunter-pusher-package',
    ],
    campaignStart: '2026-07-22',
    campaignEnd: '2026-08-21',
    beforeStart: '2026-06-24',
    beforeEnd: '2026-07-21',
    afterStart: '2026-08-22',
    afterEnd: '2026-09-18',
    status: 'Ready for Review',
    executiveSummary:
      'The Hot Rodder launch generated 111,732 paid impressions, 3,098 clicks, $2,052.32 in spend, and 170 tracked lead or request-demo outcomes across Meta and Google. The two scoped Hot Rodder pages recorded 831 sessions, 335 engaged sessions, two ecommerce purchases, and $449.14 in GA4 revenue during the flight, compared with 24 sessions before and 61 sessions after in the warehouse. The product email reached 7,702 recipients, generated 983 opens and 335 clicks, while 17 exact Hot Rodder social posts added 98,914 impressions and 2,993 interactions. Paid-platform attribution also recorded two purchases and $3,150.97 in revenue, but that platform revenue should not be treated as complete offline or distributor sales.',
    canClaim: [
      'The exact Google, Meta native-lead, and Meta website-lead campaign rows generated 111,732 impressions, 3,098 clicks, and $2,052.32 in combined spend during the actual Jul 22-Aug 21 delivery window.',
      'The scoped Hot Rodder landing and product pages recorded a substantial campaign-period lift in sessions and engaged sessions compared with both four-week comparison windows.',
      'Lead capture included 156 Meta native lead-form outcomes, eight Meta website conversions, and six Google request-demo conversions in the reporting warehouse.',
      'The product-specific Act-On email and exact Hot Rodder social posts are included in the same locked before, during, and after report.',
    ],
    cannotClaim: [
      'Complete closed sales, distributor orders, or offline revenue without CRM and Spartaco sales feedback.',
      'That every landing-page session or ecommerce purchase was caused by these campaigns because direct, organic, referral, and social traffic also reached the scoped pages.',
      'That the Meta and Google purchase values are a complete or deduplicated end-to-end ROAS record across every sales channel.',
    ],
    recommendations: [
      'Preserve the separate native lead-form and website-conversion campaign views so volume and higher-intent website outcomes remain distinguishable.',
      'Reuse the dedicated Hot Rodder page and align UTM naming across Google, Meta, email, and social in the next flight.',
      'Constrain future PMax URL expansion to the dedicated Hot Rodder experience where practical; 342 of 349 Google clicks were tied to the two Hot Rodder landing URLs, while seven clicks expanded to broader Jameson pages.',
      'Join lead and purchase signals to CRM qualification, distributor, and offline sales before making a full revenue or ROAS decision.',
    ],
    caveats: [
      'The campaign names use a 07-20 planning prefix, but paid delivery and the product email began July 22; this report uses the source-backed Jul 22-Aug 21 flight.',
      'Google Ads reports 5.559426 request-demo conversions through data-driven attribution. The daily warehouse stores six whole Google request-demo conversions, so the report uses the warehouse whole-outcome convention.',
      'Paid-platform rows attribute one Meta purchase worth $2,701.83 and one Google purchase worth $449.14. GA4 records two ecommerce purchases but only $449.14 in scoped-page revenue, so revenue is shown as attributed platform evidence rather than a deduplicated sales ledger.',
      'Current native GA4 returns 59 after-period sessions while the warehouse retains 61, a two-session variance within the approved reporting tolerance; campaign-period totals match at 831 sessions.',
      'Google landing-page reporting attributes 342 of 349 clicks to the two Hot Rodder landing URLs and seven clicks to broader Jameson pages; broad expansion pages are excluded from the GA4 headline to keep product scope strict.',
      'Creative image URLs can expire; stable Meta Ads Library preview links remain available, and current creative assets are cached locally for the report.',
    ],
    emailSearchTerms: ['07-20: Rodders: Hot Rodder'],
    socialProductNames: ['Hot Rodder'],
    includeLeadCampaignPurchases: true,
    gscPageUrls: [
      'https://jamesontools.com/lp/jameson-hot-rodder/',
      'https://jamesontools.com/product/the-hot-rodder-duct-rod-and-duct-hunter-pusher-package/',
    ],
  },
  {
    slug: 'jameson-rodders-all-terrain-wheels-2026-08-12',
    brand: 'Jameson',
    product: 'Rodders',
    parentProduct: 'Rodders',
    campaignGroupName: 'Jameson Rodders, All-Terrain Wheels | Aug 12-Sep 9, 2026',
    campaignNames: [
      '[LEAD] Performance Max | 08-10: Rodders - All Terrain Wheels',
      '[WEBSITE LEAD] 08-10: Rodders-All Terrain Wheels',
    ],
    sourceMediumPagePaths: ['/lp/jameson_duct-rodders_duct-hunter_selector-tool'],
    campaignStart: '2026-08-12',
    campaignEnd: '2026-09-09',
    beforeStart: '2026-07-15',
    beforeEnd: '2026-08-11',
    afterStart: '2026-09-10',
    afterEnd: '2026-10-07',
    status: 'Ready for Review',
    executiveSummary:
      'The All-Terrain Wheels campaign generated 31,288 paid impressions, 571 clicks, $1,011.04 in spend, and 12 campaign-level tracked website leads/conversions across Meta and Google. The dedicated Duct Rodder selector page recorded 358 sessions and 153 engaged sessions during the flight, up from 37 sessions and 21 engaged sessions in the four weeks before, then 5 sessions and 4 engaged sessions in the four weeks after. The product email reached 7,399 recipients, generated 781 opens and 89 clicks, while two exact Rodders social posts added 2,487 impressions and 9 interactions. The evidence shows a clear campaign-period lift in qualified product attention, but no tracked online purchase revenue.',
    canClaim: [
      'The exact 08-10 Google and Meta campaign rows generated 31,288 impressions, 571 clicks, and $1,011.04 in combined spend during the official flight.',
      'The dedicated Duct Rodder selector page recorded a sharp during-period lift in sessions and engaged sessions compared with both four-week comparison windows.',
      'Meta campaign-level reporting recorded 12 website conversions, while Google contributed reach and traffic plus a fractional request-demo attribution signal.',
      'The product-specific Act-On email and exact Rodders social posts are included in the same locked before, during, and after report.',
    ],
    cannotClaim: [
      'Closed sales, distributor orders, or offline revenue without CRM and Spartaco sales feedback.',
      'True end-to-end ROAS because the included paid and GA4 rows record no completed purchase revenue.',
      'That all 358 landing-page sessions came directly from these two paid campaigns because the page also received direct, referral, organic-social, and organic-search traffic.',
    ],
    recommendations: [
      'Keep the dedicated selector page and All-Terrain Wheels naming aligned across Google, Meta, email, social, and analytics for the next Rodders flight.',
      'Compare Meta website lead quality against the campaign page engagement before scaling the strongest Awareness and Trust/Product variants.',
      'Constrain future PMax URL expansion to the dedicated selector experience where practical; 89 of 90 Google clicks were tied to that page, while one click expanded to /products/.',
      'Join campaign leads to CRM qualification and distributor or offline sales before making a revenue or ROAS decision.',
    ],
    caveats: [
      'Native Google Ads reports 0.475484 request-demo conversions through data-driven attribution. The daily warehouse rounds the campaign to zero Google conversions, so the dashboard headline remains 12 campaign-level Meta website conversions instead of a fractional 12.475484 cross-platform total.',
      'Meta campaign-level reporting contains 12 conversions, while the ad-level creative rows sum to 11; one campaign-level conversion is not allocated to an individual creative row.',
      'The source product taxonomy changes the Meta campaign rows from Rodders to Other on August 27, but exact campaign-name matching preserves the complete flight through September 9.',
      'Google landing-page reporting attributes 89 of 90 clicks to the dedicated Duct Rodder selector page and one click to /products/; broad URL-expansion pages are excluded from the GA4 headline to keep product scope strict.',
      'The after period contains only five recorded page sessions through September 18 and zero thereafter in the current warehouse window.',
      'Creative image URLs can expire; stable Meta Ads Library preview links remain available, and video thumbnails are cached locally for the report.',
    ],
    emailSearchTerms: ['08-10: Rodders-All Terrain Wheels', 'All Terrain Wheels'],
    socialProductNames: ['Rodders'],
  },
  {
    slug: 'jameson-tree-tools-climbing-saw-scabbard-2026-08-20',
    brand: 'Jameson',
    product: 'Climbing Saw',
    parentProduct: 'Tree Tools & Poles',
    campaignGroupName: 'Jameson Tree Tools, Climbing Saw & Scabbard | Aug 20-Sep 18, 2026',
    campaignNames: [
      '[LEAD] Performance Max | 08-17: Tree Tools-Climbing Saw & Scabbard',
      '[WEBSITE LEAD] 08-17: Tree Tools-Climbing Saw & Scabbard',
    ],
    sourceMediumPagePaths: ['/lp/jameson-tree-tools-climbing-saw-hard-scabbard'],
    campaignStart: '2026-08-20',
    campaignEnd: '2026-09-18',
    beforeStart: '2026-07-23',
    beforeEnd: '2026-08-19',
    afterStart: '2026-09-19',
    afterEnd: '2026-10-16',
    status: 'Ready for Review',
    executiveSummary:
      'The Climbing Saw & Scabbard campaign generated 78,514 paid impressions, 1,956 clicks, $2,313.06 in spend, and 28 tracked website leads/conversions across Meta and Google during the official Aug 20-Sep 18 flight. The dedicated campaign page recorded 1,329 sessions and 610 engaged sessions, compared with 33 sessions and 29 engaged sessions in the four weeks before. Meta also attributed three purchases and $2,464.63 in revenue, while the scoped GA4 page recorded no ecommerce purchases or revenue. The product email reached 23,021 recipients and generated 502 clicks, while 20 exact Climbing Saw social posts added 2,566 impressions and 47 interactions. The full four-week after window contains a separate Climbing Saw campaign that began Oct 8, so only the 83 sessions recorded from Sep 19-Oct 7 should be read as the clean post-campaign baseline.',
    canClaim: [
      'The exact 08-17 Google and Meta campaign rows generated 78,514 impressions, 1,956 clicks, and $2,313.06 in combined spend during the official flight.',
      'The dedicated Climbing Saw & Scabbard landing page recorded a large campaign-period lift in sessions and engaged sessions versus the four weeks before.',
      'Lead capture included 25 Meta website conversions and three Google campaign-level tracked conversions in the reporting warehouse.',
      'The product-specific Act-On email and exact Climbing Saw social posts are included in the same locked before, during, and after report.',
    ],
    cannotClaim: [
      'Closed sales, distributor orders, or offline revenue without CRM and Spartaco sales feedback.',
      'That Meta-attributed purchase revenue is a deduplicated end-to-end ROAS record; the scoped GA4 landing page records no completed ecommerce revenue.',
      'That the full four-week after-period traffic represents residual lift from this flight because the separate Oct 8 Climbing Saw campaign drove most of that period.',
    ],
    recommendations: [
      'Preserve the dedicated Climbing Saw landing page and exact campaign naming across Google, Meta, email, social, and analytics for future flights.',
      'Compare the high-delivery Climbing Saw Video 1 audiences with the lower-volume Video 2 and static variants using qualified website leads and downstream sales acceptance.',
      'Keep the Aug/Sep and Oct/Nov Climbing Saw flights as separate saved reports, even though they reuse the same landing page and product taxonomy.',
      'Join the 28 tracked website outcomes and Meta-attributed purchases to CRM qualification, distributor, and offline sales before making a full revenue or ROAS decision.',
    ],
    caveats: [
      'The campaign names use an 08-17 planning prefix, while Monday and the source data place the official flight at Aug 20-Sep 18. Google delivery ends Sep 10, and Meta includes a zero-delivery row on Sep 19 outside the official window.',
      'Meta campaign-level reporting contains 25 conversions, while the available ad-level creative rows contain 19 leads; six campaign-level outcomes are not allocated in the current creative-detail history.',
      'Meta attributes three purchases and $2,464.63 in revenue to this website-lead campaign. The dedicated landing page records no GA4 ecommerce purchases or revenue, so platform revenue is shown as attribution evidence rather than a reconciled sales ledger.',
      'The after period overlaps the separate 10-05/Oct 8 Climbing Saw flight: 83 landing-page sessions and 17 engaged sessions occurred Sep 19-Oct 7, while 748 sessions and 308 engaged sessions occurred after the new flight began Oct 8.',
      'The source product taxonomy changes the paid campaign rows from Climbing Saw to Other late in the flight, but exact campaign-name matching preserves the complete official run.',
      'Creative image URLs can expire; stable Meta Ads Library preview links remain available, and representative video thumbnails are cached locally for the report.',
    ],
    emailSearchTerms: ['08-17: Tree Tools - Climbing Saw & Scabbard', 'Climbing Saw & Scabbard'],
    socialProductNames: ['Climbing Saw'],
    includeLeadCampaignPurchases: true,
    gscPageUrls: [
      'https://jamesontools.com/lp/jameson-tree-tools-climbing-saw-hard-scabbard/',
    ],
  },
];

function paramsFor(config: SpartacoWrapupConfig, start: string, end: string): SpartacoFilterParams {
  return {
    ...BASE_PARAMS,
    brand: config.brand,
    product: config.product,
    start,
    end,
    // comp values are required by the existing product fetcher but ignored by this wrap-up period summary.
    compStart: start,
    compEnd: end,
  };
}

function pctChange(current: number, previous: number): number | null {
  if (!previous) return current > 0 ? null : 0;
  return (current - previous) / previous;
}

function openRate(row: ProductPerformanceRow): number {
  return row.email_total_sent > 0 ? row.email_opens / row.email_total_sent : 0;
}

function clickRate(row: ProductPerformanceRow): number {
  return row.email_total_sent > 0 ? row.email_clicks / row.email_total_sent : 0;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function weekStartKey(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return isoDate(d);
}

function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function bucketFor(dateStr: string, grain: TimeSeriesGrain): string {
  if (grain === 'day') return dateStr;
  if (grain === 'week') return weekStartKey(dateStr);
  return monthKey(dateStr);
}

function bucketLabel(bucket: string, grain: TimeSeriesGrain): string {
  if (grain === 'day') {
    const d = new Date(`${bucket}T00:00:00Z`);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  if (grain === 'week') {
    const d = new Date(`${bucket}T00:00:00Z`);
    return 'Wk ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  const [yr, mo] = bucket.split('-');
  const d = new Date(Date.UTC(Number(yr), Number(mo) - 1, 1));
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function emptyTimeSeriesPoint(bucket: string, grain: TimeSeriesGrain): ProductTimeSeriesPoint {
  return {
    bucket,
    label: bucketLabel(bucket, grain),
    ad_cost: 0,
    ad_impressions: 0,
    ad_clicks: 0,
    ad_conversions: 0,
    ad_purchases: 0,
    ad_revenue: 0,
    ad_roas: 0,
    ad_cpl: 0,
    ga4_sessions: 0,
    ga4_engaged_sessions: 0,
    ga4_purchases: 0,
    ga4_revenue: 0,
    email_total_sent: 0,
    email_opens: 0,
    email_clicks: 0,
    email_open_rate: 0,
    email_click_rate: 0,
    gsc_clicks: 0,
    gsc_impressions: 0,
    gsc_ctr: 0,
    gsc_avg_position: 0,
    gsc_keywords_ranked: 0,
    social_post_count: 0,
    social_impressions: 0,
    social_interactions: 0,
    social_engagement: 0,
    social_engagement_rate: 0,
  };
}

function fillTimeSeriesWindow(
  points: ProductTimeSeriesPoint[],
  grain: TimeSeriesGrain,
  start: string,
  end: string
): ProductTimeSeriesPoint[] {
  const byBucket = new Map(points.map((point) => [point.bucket, point]));
  const buckets: string[] = [];
  let cursor = new Date(`${bucketFor(start, grain)}${grain === 'month' ? '-01' : ''}T00:00:00Z`);
  const endBucket = bucketFor(end, grain);

  while (true) {
    const bucket = grain === 'month' ? isoDate(cursor).slice(0, 7) : isoDate(cursor);
    buckets.push(bucket);
    if (bucket === endBucket) break;
    if (grain === 'day') cursor = addDays(cursor, 1);
    else if (grain === 'week') cursor = addDays(cursor, 7);
    else cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1));
  }

  return buckets.map((bucket) => byBucket.get(bucket) ?? emptyTimeSeriesPoint(bucket, grain));
}

const PAID_CHANNEL_GROUPS = new Set([
  'Cross-network',
  'Paid Search',
  'Paid Social',
  'Paid Shopping',
  'Paid Video',
  'Display',
]);

function isPaidChannelGroup(label: string): boolean {
  return PAID_CHANNEL_GROUPS.has(label) || label.toLowerCase().includes('paid');
}

type WrapupGa4SourceRow = {
  page_path?: string | null;
  date?: string | null;
  ga4_source: string | null;
  ga4_medium: string | null;
  ga4_default_channel_group: string | null;
  ga4_pageviews?: number | null;
  ga4_total_users?: number | null;
  ga4_sessions: number | null;
  ga4_engaged_sessions: number | null;
  ga4_purchases: number | null;
  ga4_total_revenue: number | null;
  ga4_add_to_carts: number | null;
  ga4_checkouts?: number | null;
};

type WrapupSocialRow = {
  date: string | null;
  social_post_id: string | null;
  social_impressions: number | null;
  social_interactions: number | null;
  social_engagement: number | null;
};

type WrapupGscRow = {
  date: string | null;
  gsc_query: string | null;
  gsc_clicks: number | null;
  gsc_impressions: number | null;
  gsc_position: number | null;
};

type ActOnEmailRow = {
  id: number;
  email_id: string | null;
  email_name: string | null;
  subject_line: string | null;
  total_sent: number | null;
  opens: number | null;
  clicks: number | null;
  open_rate: number | null;
  click_rate: number | null;
  report_date: string | null;
};

type WrapupAdRow = {
  date?: string | null;
  campaign_name: string | null;
  ad_channel: string | null;
  ad_origem: string | null;
  ad_impressions: number | null;
  ad_clicks: number | null;
  ad_cost: number | null;
  ad_conversions: number | null;
  ad_purchases?: number | null;
  ad_revenue?: number | null;
  /** Lead/Sales roll-up classification (Sep 2026 Conversion Review). */
  type: 'LEAD' | 'SALES';
};

function sourceMediumKey(source: string | null, medium: string | null) {
  const s = source || '(direct)';
  const m = medium || '(none)';
  return `${s} / ${m}`;
}

const LANDING_PAGE_GA4_SELECT = 'date,page_path,ga4_source,ga4_medium,ga4_default_channel_group,ga4_sessions,ga4_engaged_sessions,ga4_pageviews,ga4_total_users,ga4_purchases,ga4_total_revenue,ga4_add_to_carts,ga4_checkouts';

async function fetchLandingPageGa4Rows(
  config: SpartacoWrapupConfig,
  start: string,
  end: string
): Promise<WrapupGa4SourceRow[]> {
  validateGa4ExcludedRows(config);
  const supabase = createSpartacoSupabaseClient();
  const rows: WrapupGa4SourceRow[] = [];

  if (config.sourceMediumPagePaths.length > 0) {
    const pagePathFilter = config.sourceMediumPagePaths.map((path) => `page_path.eq.${path}`).join(',');
    const data = await collectSpartacoRows((from, to) => supabase
      .from('spartaco_master_products')
      .select(LANDING_PAGE_GA4_SELECT)
      .eq('source', 'ga4')
      .gte('date', start)
      .lte('date', end)
      .or(pagePathFilter)
      .order('date').order('page_path').order('ga4_source').order('ga4_medium').order('ga4_default_channel_group')
      .range(from, to));
    rows.push(...((data ?? []) as WrapupGa4SourceRow[]));
  }

  for (const rule of config.sourceMediumScopedPageRules ?? []) {
    const ruleStart = rule.start && rule.start > start ? rule.start : start;
    const ruleEnd = rule.end && rule.end < end ? rule.end : end;
    if (ruleStart > ruleEnd) continue;

    let query = supabase
      .from('spartaco_master_products')
      .select(LANDING_PAGE_GA4_SELECT)
      .eq('source', 'ga4')
      .gte('date', ruleStart)
      .lte('date', ruleEnd)
      .eq('page_path', rule.pagePath)
      .limit(10000);

    if (rule.sources?.length) query = query.in('ga4_source', rule.sources);
    if (rule.mediums?.length) query = query.in('ga4_medium', rule.mediums);
    if (rule.channelGroups?.length) query = query.in('ga4_default_channel_group', rule.channelGroups);

    const { data, error } = await query;
    if (error) throw error;
    rows.push(...((data ?? []) as WrapupGa4SourceRow[]));
  }

  return filterGa4ExcludedRows(config, rows);
}

async function fetchWrapupSocialRows(
  config: SpartacoWrapupConfig,
  start: string,
  end: string,
): Promise<WrapupSocialRow[] | null> {
  const postIds = config.socialPostIds;
  if (postIds !== undefined && postIds.length === 0) return [];
  if (postIds === undefined && !config.socialProductNames?.length) return null;
  const supabase = createSpartacoSupabaseClient();
  const dates = config.socialPostDates;
  let query = supabase
    .from('spartaco_master_products')
    .select('date,social_post_id,social_impressions,social_interactions,social_engagement')
    .eq('source', 'social')
    .eq('brand', config.brand)
    .in(postIds !== undefined ? 'social_post_id' : 'monday_product', postIds ?? config.socialProductNames!);
  // Only reviewed exact-ID configurations may bypass the legacy date window.
  // Fetch once per selection, never OR in product rows or query the broad brand.
  const overrideDates = postIds !== undefined && dates !== undefined;
  if (!overrideDates) query = query.gte('date', start).lte('date', end);
  const { data, error } = await query.limit(10000);
  if (error) throw error;
  const rows = (data ?? []) as WrapupSocialRow[];
  if (!overrideDates) return rows;
  return rows.map(row => row.social_post_id && Object.hasOwn(dates, row.social_post_id)
    ? { ...row, date: dates[row.social_post_id] } : row)
    .filter(row => row.date !== null && row.date >= start && row.date <= end);
}

async function fetchWrapupGscRows(
  config: SpartacoWrapupConfig,
  start: string,
  end: string,
): Promise<WrapupGscRow[] | null> {
  if (!config.gscPageUrls?.length) return null;
  const supabase = createSpartacoSupabaseClient();
  const { data, error } = await supabase
    .from('spartaco_master_products')
    .select('date,gsc_query,gsc_clicks,gsc_impressions,gsc_position')
    .eq('source', 'gsc')
    .eq('brand', config.brand)
    .gte('date', start)
    .lte('date', end)
    .in('gsc_page', config.gscPageUrls)
    .limit(10000);
  if (error) throw error;
  return (data ?? []) as WrapupGscRow[];
}

function summarizeSocial(rows: WrapupSocialRow[]) {
  const impressions = rows.reduce((sum, row) => sum + (Number(row.social_impressions) || 0), 0);
  const interactions = rows.reduce((sum, row) => sum + (Number(row.social_interactions) || 0), 0);
  return {
    social_post_count: new Set(rows.map((row) => row.social_post_id).filter(Boolean)).size,
    social_impressions: impressions,
    social_interactions: interactions,
    social_engagement: rows.reduce((sum, row) => sum + (Number(row.social_engagement) || 0), 0),
    social_engagement_rate: impressions > 0 ? interactions / impressions : 0,
  };
}

function withExactSocial(summary: ProductPerformanceRow, rows: WrapupSocialRow[] | null): ProductPerformanceRow {
  return rows === null ? summary : { ...summary, ...summarizeSocial(rows) };
}

function summarizeGsc(rows: WrapupGscRow[]) {
  const clicks = rows.reduce((sum, row) => sum + (Number(row.gsc_clicks) || 0), 0);
  const impressions = rows.reduce((sum, row) => sum + (Number(row.gsc_impressions) || 0), 0);
  const weightedPosition = rows.reduce(
    (sum, row) => sum + (Number(row.gsc_position) || 0) * (Number(row.gsc_impressions) || 0),
    0,
  );
  return {
    gsc_clicks: clicks,
    gsc_impressions: impressions,
    gsc_ctr: impressions > 0 ? clicks / impressions : 0,
    gsc_avg_position: impressions > 0 ? weightedPosition / impressions : 0,
    gsc_keywords_ranked: new Set(rows.map((row) => row.gsc_query).filter(Boolean)).size,
  };
}

function withExactGsc(summary: ProductPerformanceRow, rows: WrapupGscRow[] | null): ProductPerformanceRow {
  return rows === null ? summary : { ...summary, ...summarizeGsc(rows) };
}

function summarizeLandingPageGa4(rows: WrapupGa4SourceRow[]) {
  return rows.reduce(
    (acc, row) => {
      acc.ga4_sessions += Number(row.ga4_sessions) || 0;
      acc.ga4_engaged_sessions += Number(row.ga4_engaged_sessions) || 0;
      acc.ga4_pageviews += Number(row.ga4_pageviews) || 0;
      acc.ga4_total_users += Number(row.ga4_total_users) || 0;
      acc.ga4_purchases += Number(row.ga4_purchases) || 0;
      acc.ga4_total_revenue += Number(row.ga4_total_revenue) || 0;
      acc.ga4_add_to_carts += Number(row.ga4_add_to_carts) || 0;
      acc.ga4_checkouts += Number(row.ga4_checkouts) || 0;
      return acc;
    },
    {
      ga4_sessions: 0,
      ga4_engaged_sessions: 0,
      ga4_pageviews: 0,
      ga4_total_users: 0,
      ga4_purchases: 0,
      ga4_total_revenue: 0,
      ga4_add_to_carts: 0,
      ga4_checkouts: 0,
    }
  );
}

function withEmailDetails(summary: ProductPerformanceRow, emailDetails: SpartacoProductWrapup['emailDetails']): ProductPerformanceRow {
  return {
    ...summary,
    email_total_sent: emailDetails.reduce((sum, email) => sum + email.totalSent, 0),
    email_opens: emailDetails.reduce((sum, email) => sum + email.opens, 0),
    email_clicks: emailDetails.reduce((sum, email) => sum + email.clicks, 0),
  };
}

function withExactEmailTimeSeries(
  points: ProductTimeSeriesPoint[],
  emailDetails: SpartacoProductWrapup['emailDetails'],
  config: SpartacoWrapupConfig,
  grain: TimeSeriesGrain,
): ProductTimeSeriesPoint[] {
  // Legacy reports retain their product-level timeline. Explicit campaign scopes
  // must use the same complete send inventory as the campaign email scorecard.
  if (!config.emailSearchTerms?.length) return points;
  const emailsByBucket = new Map<string, { sent: number; opens: number; clicks: number }>();
  for (const email of emailDetails) {
    const bucket = bucketFor(email.date, grain);
    const totals = emailsByBucket.get(bucket) ?? { sent: 0, opens: 0, clicks: 0 };
    totals.sent += email.totalSent;
    totals.opens += email.opens;
    totals.clicks += email.clicks;
    emailsByBucket.set(bucket, totals);
  }
  return points.map((point) => {
    const totals = emailsByBucket.get(point.bucket) ?? { sent: 0, opens: 0, clicks: 0 };
    return {
      ...point,
      email_total_sent: totals.sent,
      email_opens: totals.opens,
      email_clicks: totals.clicks,
      email_open_rate: totals.sent > 0 ? totals.opens / totals.sent : 0,
      email_click_rate: totals.sent > 0 ? totals.clicks / totals.sent : 0,
    };
  });
}

function zeroPaidMetrics(summary: ProductPerformanceRow): ProductPerformanceRow {
  return {
    ...summary,
    ad_impressions: 0,
    ad_clicks: 0,
    ad_cost: 0,
    ad_conversions: 0,
    ad_purchases: 0,
    ad_revenue: 0,
  };
}

function zeroPaidMetricsOutsideCampaign(
  points: ProductTimeSeriesPoint[],
  config: SpartacoWrapupConfig,
  grain: TimeSeriesGrain,
): ProductTimeSeriesPoint[] {
  return points.map((point) => {
    const start = new Date(`${point.bucket}${grain === 'month' ? '-01' : ''}T00:00:00Z`);
    const end = grain === 'day'
      ? start
      : grain === 'week'
        ? addDays(start, 6)
        : new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
    const campaignStart = new Date(`${config.campaignStart}T00:00:00Z`);
    const campaignEnd = new Date(`${config.campaignEnd}T00:00:00Z`);
    const outsideCampaign = end < campaignStart || start > campaignEnd;
    if (!outsideCampaign) return point;
    return {
      ...point,
      ad_impressions: 0,
      ad_clicks: 0,
      ad_cost: 0,
      ad_conversions: 0,
      ad_purchases: 0,
      ad_revenue: 0,
      ad_roas: 0,
      ad_cpl: 0,
    };
  });
}

function withLandingPageGa4(summary: ProductPerformanceRow, rows: WrapupGa4SourceRow[]): ProductPerformanceRow {
  return {
    ...summary,
    ...summarizeLandingPageGa4(rows),
  };
}

type CampaignAdSummary = Pick<
  ProductPerformanceRow,
  'ad_impressions' | 'ad_clicks' | 'ad_cost' | 'ad_conversions' | 'ad_purchases' | 'ad_revenue'
>;

function emptyCampaignAdSummary(): CampaignAdSummary {
  return {
    ad_impressions: 0,
    ad_clicks: 0,
    ad_cost: 0,
    ad_conversions: 0,
    ad_purchases: 0,
    ad_revenue: 0,
  };
}

function includesAny(value: string | null | undefined, terms: string[] | undefined) {
  if (!terms || terms.length === 0) return true;
  const searchable = String(value ?? '').toLowerCase();
  return terms.some((term) => searchable.includes(term.toLowerCase()));
}

function filterMetaAdRowsForWrapup(config: SpartacoWrapupConfig, rows: Record<string, unknown>[]) {
  return rows.filter((row) => {
    if (!includesAny(String(row.ad_name ?? ''), config.metaAdNameIncludes)) return false;
    if (!includesAny(String(row.adset_name ?? ''), config.metaAdsetNameIncludes)) return false;
    return true;
  });
}

async function fetchCampaignAdRows(config: SpartacoWrapupConfig, start: string, end: string): Promise<WrapupAdRow[]> {
  const supabase = createSpartacoSupabaseClient();

  if (config.paidMetricsSource === 'meta_ad_filter') {
    const tableByBrand: Record<string, string> = {
      Jameson: 'jameson_meta_ads',
      Huskie: 'huskie_meta_ads',
      Tiiger: 'huskie_meta_ads',
      Ronin: 'ronin_meta_ads',
    };
    const table = tableByBrand[config.brand];
    if (!table) return [];

    const data = await collectSpartacoRows((from, to) => supabase
      .from(table)
      .select('date,campaign_name,ad_name,adset_name,impressions,clicks,cost,leads,purchases,revenue')
      .gte('date', start)
      .lte('date', end)
      .in('campaign_name', config.campaignNames)
      .order('date').order('id').range(from, to));

    return filterMetaAdRowsForWrapup(config, (data ?? []) as Record<string, unknown>[]).map((row) => ({
      date: row.date as string | null,
      campaign_name: String(row.campaign_name ?? ''),
      ad_channel: 'Meta',
      ad_origem: `${config.brand.toLowerCase()}_meta`,
      ad_impressions: Number(row.impressions) || 0,
      ad_clicks: Number(row.clicks) || 0,
      ad_cost: Number(row.cost) || 0,
      ad_conversions: Number(row.leads) || 0,
      ad_purchases: Number(row.purchases) || 0,
      ad_revenue: Number(row.revenue) || 0,
      type: deriveSpartacoCampaignType({ brand: config.brand, campaignName: String(row.campaign_name ?? '') }),
    })) satisfies WrapupAdRow[];
  }

  const data = await collectSpartacoRows((from, to) => supabase
    .from('spartaco_master_products')
    .select('date,campaign_name,ad_channel,ad_origem,ad_type,ad_impressions,ad_clicks,ad_cost,ad_conversions,ad_purchases,ad_revenue')
    .eq('source', 'ads')
    .gte('date', start)
    .lte('date', end)
    .in('campaign_name', config.campaignNames)
    .order('date').order('campaign_name').order('ad_channel').order('ad_origem').order('brand').order('product')
    .range(from, to));
  const campaignRows = ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    date: row.date as string | null,
    campaign_name: (row.campaign_name as string | null) ?? null,
    ad_channel: (row.ad_channel as string | null) ?? null,
    ad_origem: (row.ad_origem as string | null) ?? null,
    ad_impressions: Number(row.ad_impressions) || 0,
    ad_clicks: Number(row.ad_clicks) || 0,
    ad_cost: Number(row.ad_cost) || 0,
    ad_conversions: Number(row.ad_conversions) || 0,
    ad_purchases: Number(row.ad_purchases) || 0,
    ad_revenue: Number(row.ad_revenue) || 0,
    type: deriveSpartacoCampaignType({
      brand: config.brand,
      campaignName: row.campaign_name as string | null,
      rawType: row.ad_type as string | null,
    }),
  })) satisfies WrapupAdRow[];
  if (config.paidMetricsSource === 'campaign_with_meta_ads') {
    const metaRows = await fetchCampaignAdRows({ ...config, paidMetricsSource: 'meta_ad_filter' }, start, end);
    return [...campaignRows.filter(row => !/meta/i.test(`${row.ad_channel} ${row.ad_origem}`)), ...metaRows];
  }
  return campaignRows;
}

/**
 * Blends impressions/clicks/cost across every campaign touching this product (total paid
 * media footprint). Conversions remain scoped to Lead rows and the default purchase/revenue
 * behavior remains scoped to Sales rows. A report can explicitly opt into verified purchase
 * actions from Lead rows when native platform evidence proves those outcomes occurred there.
 */
function summarizeCampaignAdRows(
  rows: Awaited<ReturnType<typeof fetchCampaignAdRows>>,
  includeLeadCampaignPurchases = false,
  includeSalesCampaignLeads = false,
): CampaignAdSummary {
  return rows.reduce((acc, row) => {
    acc.ad_impressions += Number(row.ad_impressions) || 0;
    acc.ad_clicks += Number(row.ad_clicks) || 0;
    acc.ad_cost += Number(row.ad_cost) || 0;
    if (row.type === 'LEAD') {
      acc.ad_conversions += Number(row.ad_conversions) || 0;
      if (includeLeadCampaignPurchases) {
        acc.ad_purchases += Number(row.ad_purchases) || 0;
        acc.ad_revenue += Number(row.ad_revenue) || 0;
      }
    } else {
      if (includeSalesCampaignLeads) acc.ad_conversions += Number(row.ad_conversions) || 0;
      acc.ad_purchases += Number(row.ad_purchases) || 0;
      acc.ad_revenue += Number(row.ad_revenue) || 0;
    }
    return acc;
  }, emptyCampaignAdSummary());
}

/** Sum of ad_cost for rows of a single campaign type — used to keep CPL and ROAS scoped to
 *  their own category's spend instead of the blended total (never double-count spend). */
function sumCostByType(rows: Awaited<ReturnType<typeof fetchCampaignAdRows>>, type: 'LEAD' | 'SALES'): number {
  return rows.filter((row) => row.type === type).reduce((sum, row) => sum + (Number(row.ad_cost) || 0), 0);
}

export function hasSpartacoCampaignType(
  rows: Array<{ type: 'LEAD' | 'SALES' }>,
  type: 'LEAD' | 'SALES'
): boolean {
  return rows.some((row) => row.type === type);
}

function withCampaignAdSummary(summary: ProductPerformanceRow, adSummary: CampaignAdSummary): ProductPerformanceRow {
  return {
    ...summary,
    ...adSummary,
  };
}

function paidTrafficRowForAd(row: WrapupAdRow): Pick<TrafficBreakdownRow, 'label' | 'sublabel' | 'channelGroup'> {
  const campaign = (row.campaign_name ?? '').toLowerCase();
  const channel = (row.ad_channel ?? '').toLowerCase();
  const origem = (row.ad_origem ?? '').toLowerCase();

  if (channel.includes('meta') || origem.includes('meta') || campaign.includes('facebook')) {
    const isWebsiteConversion = campaign.includes('utility pole maintenance');
    return {
      label: 'fb',
      sublabel: 'paid',
      channelGroup: isWebsiteConversion ? 'Paid Social' : 'Paid Social',
    };
  }

  if (channel.includes('google') || origem.includes('google') || campaign.includes('p.max') || campaign.includes('performance max') || campaign.includes('[sales]')) {
    return { label: 'google', sublabel: 'cpc', channelGroup: 'Cross-network' };
  }

  return { label: 'paid', sublabel: 'other', channelGroup: 'Paid Other' };
}

function buildCampaignPaidTrafficRows(rows: Awaited<ReturnType<typeof fetchCampaignAdRows>>, includeSalesCampaignLeads = false): TrafficBreakdownRow[] {
  const grouped = new Map<string, TrafficBreakdownRow>();
  for (const row of rows) {
    const meta = paidTrafficRowForAd(row);
    const key = `${meta.label} / ${meta.sublabel}`;
    const existing = grouped.get(key) ?? {
      ...meta,
      ga4_sessions: 0,
      prev_sessions: 0,
      ga4_engaged_sessions: 0,
      prev_engaged: 0,
      tracked_leads: 0,
      prev_tracked_leads: 0,
      ga4_purchases: 0,
      prev_purchases: 0,
      ga4_total_revenue: 0,
      prev_revenue: 0,
      ga4_add_to_carts: 0,
      prev_carts: 0,
    };
    if (row.type === 'LEAD' || includeSalesCampaignLeads) existing.tracked_leads += Number(row.ad_conversions) || 0;
    grouped.set(key, existing);
  }
  return Array.from(grouped.values());
}

function buildLandingPageGa4TimeSeries(
  rows: WrapupGa4SourceRow[],
  grain: TimeSeriesGrain
): Map<string, Pick<ProductTimeSeriesPoint, 'ga4_sessions' | 'ga4_engaged_sessions' | 'ga4_purchases' | 'ga4_revenue'>> {
  const buckets = new Map<string, { sessions: number; engaged: number; purchases: number; revenue: number }>();
  for (const row of rows) {
    if (!row.date) continue;
    const bucket = bucketFor(row.date, grain);
    const existing = buckets.get(bucket) ?? { sessions: 0, engaged: 0, purchases: 0, revenue: 0 };
    existing.sessions += Number(row.ga4_sessions) || 0;
    existing.engaged += Number(row.ga4_engaged_sessions) || 0;
    existing.purchases += Number(row.ga4_purchases) || 0;
    existing.revenue += Number(row.ga4_total_revenue) || 0;
    buckets.set(bucket, existing);
  }

  return new Map(
    Array.from(buckets.entries()).map(([bucket, values]) => [
      bucket,
      {
        ga4_sessions: values.sessions,
        ga4_engaged_sessions: values.engaged,
        ga4_purchases: values.purchases,
        ga4_revenue: values.revenue,
      },
    ])
  );
}

/** Keep an opted-in reconciled paid snapshot consistent in cards, charts and exports. */
function withExactCampaignPaidTimeSeries(
  points: ProductTimeSeriesPoint[],
  rows: WrapupAdRow[],
  config: SpartacoWrapupConfig,
  grain: TimeSeriesGrain,
): ProductTimeSeriesPoint[] {
  if (config.paidMetricsSource !== 'campaign_with_meta_ads') return points;
  const grouped = new Map<string, WrapupAdRow[]>();
  for (const row of rows) {
    if (!row.date) throw new Error('Missing campaign reporting date');
    const key = bucketFor(row.date, grain);
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }
  return points.map(point => {
    const summary = summarizeCampaignAdRows(grouped.get(point.bucket) ?? [], config.includeLeadCampaignPurchases, config.includeSalesCampaignLeads);
    return { ...point, ...summary,
      ad_cpl: summary.ad_conversions > 0 ? summary.ad_cost / summary.ad_conversions : 0,
      ad_roas: summary.ad_cost > 0 ? summary.ad_revenue / summary.ad_cost : 0,
    };
  });
}

function mergeLandingPageGa4TimeSeries(
  points: ProductTimeSeriesPoint[],
  landingPageGa4ByBucket: Map<string, Pick<ProductTimeSeriesPoint, 'ga4_sessions' | 'ga4_engaged_sessions' | 'ga4_purchases' | 'ga4_revenue'>>
) {
  return points.map((point) => ({
    ...point,
    ga4_sessions: landingPageGa4ByBucket.get(point.bucket)?.ga4_sessions ?? 0,
    ga4_engaged_sessions: landingPageGa4ByBucket.get(point.bucket)?.ga4_engaged_sessions ?? 0,
    ga4_purchases: landingPageGa4ByBucket.get(point.bucket)?.ga4_purchases ?? 0,
    ga4_revenue: landingPageGa4ByBucket.get(point.bucket)?.ga4_revenue ?? 0,
  }));
}

function mergeExactSocialTimeSeries(
  points: ProductTimeSeriesPoint[],
  rows: WrapupSocialRow[] | null,
  grain: TimeSeriesGrain,
): ProductTimeSeriesPoint[] {
  if (rows === null) return points;
  const byBucket = new Map<string, { impressions: number; interactions: number; engagement: number; postIds: Set<string> }>();
  for (const row of rows) {
    if (!row.date) continue;
    const bucket = bucketFor(row.date, grain);
    const values = byBucket.get(bucket) ?? { impressions: 0, interactions: 0, engagement: 0, postIds: new Set<string>() };
    values.impressions += Number(row.social_impressions) || 0;
    values.interactions += Number(row.social_interactions) || 0;
    values.engagement += Number(row.social_engagement) || 0;
    if (row.social_post_id) values.postIds.add(row.social_post_id);
    byBucket.set(bucket, values);
  }
  return points.map((point) => {
    const values = byBucket.get(point.bucket);
    return {
      ...point,
      social_post_count: values?.postIds.size ?? 0,
      social_impressions: values?.impressions ?? 0,
      social_interactions: values?.interactions ?? 0,
      social_engagement: values?.engagement ?? 0,
      social_engagement_rate: values && values.impressions > 0 ? values.interactions / values.impressions : 0,
    };
  });
}

function withNativePageGscTimeSeries(config: SpartacoWrapupConfig, points: ProductTimeSeriesPoint[], grain: TimeSeriesGrain): ProductTimeSeriesPoint[] {
  if (!config.gscPageMetricsSnapshot) return points;
  return points.map(point => {
    const rows = config.gscPageMetricsSnapshot!.rows.filter(row => bucketFor(row.date, grain) === point.bucket);
    return { ...point, ...pageMetrics({ ...config, gscPageMetricsSnapshot: { ...config.gscPageMetricsSnapshot!, rows } }, config.beforeStart, config.afterEnd) };
  });
}

function mergeExactGscTimeSeries(
  points: ProductTimeSeriesPoint[],
  rows: WrapupGscRow[] | null,
  grain: TimeSeriesGrain,
): ProductTimeSeriesPoint[] {
  if (rows === null) return points;
  const byBucket = new Map<string, WrapupGscRow[]>();
  for (const row of rows) {
    if (!row.date) continue;
    const bucket = bucketFor(row.date, grain);
    byBucket.set(bucket, [...(byBucket.get(bucket) ?? []), row]);
  }
  return points.map((point) => ({
    ...point,
    ...summarizeGsc(byBucket.get(point.bucket) ?? []),
  }));
}

function isRelevantWrapupEmail(config: SpartacoWrapupConfig, row: Pick<ActOnEmailRow, 'email_name' | 'subject_line'>): boolean {
  const searchable = `${row.email_name ?? ''} ${row.subject_line ?? ''}`.toLowerCase();
  const terms = config.emailSearchTerms ?? ['material handling', 'material lifting', 'material', 'lift', 'lifts', 'lifting', 'power ascender', 'titan lift', 'ronin-lift'];
  return terms.some((term) => searchable.includes(term.toLowerCase()));
}

function emailSearchOrFilter(config: SpartacoWrapupConfig): string {
  const terms = config.emailSearchTerms ?? ['Material', 'Lift', 'Handling', 'Ascender', 'Titan'];
  return terms
    .flatMap((term) => [`email_name.ilike.%${term}%`, `subject_line.ilike.%${term}%`])
    .join(',');
}

async function buildEmailDetails(config: SpartacoWrapupConfig) {
  const supabase = createSpartacoSupabaseClient();
  const { data, error } = await supabase
    .from('act_on_emails')
    .select('id,email_id,email_name,subject_line,total_sent,opens,clicks,open_rate,click_rate,report_date')
    .gte('report_date', config.campaignStart)
    .lte('report_date', config.campaignEnd)
    .or(emailSearchOrFilter(config))
    .order('report_date', { ascending: true })
    .limit(25);

  if (error) throw error;

  return ((data ?? []) as ActOnEmailRow[])
    .filter((row) => row.report_date)
    .filter((row) => isRelevantWrapupEmail(config, row))
    .map((row) => {
      const name = row.email_name ?? 'Untitled email';
      const subjectLine = row.subject_line ?? name;
      return {
        id: row.id,
        emailId: row.email_id,
        date: row.report_date!,
        name,
        subjectLine,
        totalSent: Number(row.total_sent) || 0,
        opens: Number(row.opens) || 0,
        clicks: Number(row.clicks) || 0,
        openRate: Number(row.open_rate) ? Number(row.open_rate) / 100 : 0,
        clickRate: Number(row.click_rate) ? Number(row.click_rate) / 100 : 0,
        relevance: 'Product-specific' as const,
      };
    })
    .sort((a, b) => b.totalSent - a.totalSent);
}

function buildComprehensiveSourceMediumRows(
  data: WrapupGa4SourceRow[],
  paidLeadRows: TrafficBreakdownRow[]
): TrafficBreakdownRow[] {
  type Acc = TrafficBreakdownRow;
  const rows = new Map<string, Acc>();

  for (const row of data) {
    const key = sourceMediumKey(row.ga4_source, row.ga4_medium);
    if (!key) continue;
    const [label, sublabel] = key.split(' / ');
    const existing = rows.get(key) ?? {
      label,
      sublabel,
      channelGroup: row.ga4_default_channel_group ?? undefined,
      ga4_sessions: 0,
      prev_sessions: 0,
      ga4_engaged_sessions: 0,
      prev_engaged: 0,
      tracked_leads: 0,
      prev_tracked_leads: 0,
      ga4_purchases: 0,
      prev_purchases: 0,
      ga4_total_revenue: 0,
      prev_revenue: 0,
      ga4_add_to_carts: 0,
      prev_carts: 0,
    };
    existing.ga4_sessions += Number(row.ga4_sessions) || 0;
    existing.ga4_engaged_sessions += Number(row.ga4_engaged_sessions) || 0;
    existing.ga4_purchases += Number(row.ga4_purchases) || 0;
    existing.ga4_total_revenue += Number(row.ga4_total_revenue) || 0;
    existing.ga4_add_to_carts += Number(row.ga4_add_to_carts) || 0;
    rows.set(key, existing);
  }

  // Merge paid lead/conversion counts from the product attribution layer into the
  // comprehensive GA4 source/medium table. This preserves organic/direct/referral
  // traffic while still showing the known paid outcomes by source.
  for (const paid of paidLeadRows) {
    if (!paid.tracked_leads) continue;
    const key = `${paid.label} / ${paid.sublabel ?? '(none)'}`;
    const existing = rows.get(key) ?? {
      label: paid.label,
      sublabel: paid.sublabel,
      channelGroup: paid.channelGroup,
      ga4_sessions: 0,
      prev_sessions: 0,
      ga4_engaged_sessions: 0,
      prev_engaged: 0,
      tracked_leads: 0,
      prev_tracked_leads: 0,
      ga4_purchases: 0,
      prev_purchases: 0,
      ga4_total_revenue: 0,
      prev_revenue: 0,
      ga4_add_to_carts: 0,
      prev_carts: 0,
    };
    existing.tracked_leads += paid.tracked_leads;
    existing.channelGroup = existing.channelGroup ?? paid.channelGroup;
    rows.set(key, existing);
  }

  return Array.from(rows.values()).sort((a, b) => {
    const aScore = a.ga4_sessions + a.tracked_leads;
    const bScore = b.ga4_sessions + b.tracked_leads;
    return bScore - aScore;
  });
}

function buildOutcomeAttribution(
  duringData: Awaited<ReturnType<typeof fetchSpartacoProductData>>,
  duringSummary: ProductPerformanceRow,
  sourceMediumRows: TrafficBreakdownRow[]
) {
  const paidTrafficRows = sourceMediumRows.filter((row) => isPaidChannelGroup(row.channelGroup ?? row.label));
  const paidSessions = paidTrafficRows.reduce((sum, row) => sum + row.ga4_sessions, 0);
  const paidEngagedSessions = paidTrafficRows.reduce((sum, row) => sum + row.ga4_engaged_sessions, 0);

  return {
    totalTrackedLeads: duringSummary.ad_conversions,
    paidTrackedLeads: duringSummary.ad_conversions,
    nonPaidTrackedLeads: null,
    totalOnlineSales: duringSummary.ga4_purchases,
    paidAttributedSales: duringSummary.ad_purchases,
    totalSessions: duringSummary.ga4_sessions,
    paidSessions,
    haloSessions: Math.max(0, duringSummary.ga4_sessions - paidSessions),
    totalEngagedSessions: duringSummary.ga4_engaged_sessions,
    paidEngagedSessions,
    haloEngagedSessions: Math.max(0, duringSummary.ga4_engaged_sessions - paidEngagedSessions),
  };
}

async function buildEmailBenchmark(config: SpartacoWrapupConfig) {
  const allProducts = await fetchSpartacoProductData({
    ...BASE_PARAMS,
    brand: config.brand,
    product: 'all',
    start: config.campaignStart,
    end: config.campaignEnd,
    compStart: config.beforeStart,
    compEnd: config.beforeEnd,
  });

  const comparable = allProducts.productRows.filter((row) => row.email_total_sent > 0);
  const sent = comparable.reduce((sum, row) => sum + row.email_total_sent, 0);
  const opens = comparable.reduce((sum, row) => sum + row.email_opens, 0);
  const clicks = comparable.reduce((sum, row) => sum + row.email_clicks, 0);

  // A product can now have separate Lead/Sales roll-up rows; email has no Lead/Sales concept
  // of its own, so combine whichever type row(s) carry this product's email data.
  const productRows = allProducts.productRows.filter((row) => row.product === config.product);
  const product = productRows.length > 0
    ? productRows.reduce((sum, row) => ({
        ...sum,
        email_total_sent: sum.email_total_sent + row.email_total_sent,
        email_opens: sum.email_opens + row.email_opens,
        email_clicks: sum.email_clicks + row.email_clicks,
      }))
    : allProducts.productRows.find((row) => row.product === config.parentProduct);

  return {
    productSent: product?.email_total_sent ?? 0,
    productOpenRate: product ? openRate(product) : 0,
    productClickRate: product ? clickRate(product) : 0,
    productClicks: product?.email_clicks ?? 0,
    comparableProducts: comparable.length,
    avgOpenRate: sent > 0 ? opens / sent : 0,
    avgClickRate: sent > 0 ? clicks / sent : 0,
  };
}

async function buildPaidOverview(
  config: SpartacoWrapupConfig,
  during: ProductPerformanceRow,
  duringCampaignAdRows: Awaited<ReturnType<typeof fetchCampaignAdRows>>
) {
  // CPL is a Lead-campaign concept, so the comparison set is restricted to Lead-typed rows —
  // otherwise a Sales campaign's stray ad_conversions would sneak into the CPL benchmark.
  const allProducts = await fetchSpartacoProductData({
    ...BASE_PARAMS,
    brand: 'all',
    product: 'all',
    productType: 'LEAD',
    start: config.campaignStart,
    end: config.campaignEnd,
    compStart: config.beforeStart,
    compEnd: config.beforeEnd,
  });

  const comparableProducts = allProducts.productRows
    .filter((row) => row.product !== config.product)
    .filter((row) => row.ad_cost > 0 && row.ad_conversions > 0);
  const benchmarkCost = comparableProducts.reduce((sum, row) => sum + row.ad_cost, 0);
  const benchmarkLeads = comparableProducts.reduce((sum, row) => sum + row.ad_conversions, 0);
  const benchmarkCpl = benchmarkLeads > 0 ? benchmarkCost / benchmarkLeads : null;
  // CPL and ROAS use only their own campaign type's spend — the blended `during.ad_cost`
  // (used for the impressions/clicks/cost cards below) would overstate CPL or dilute ROAS
  // whenever a product has both a Lead and a Sales campaign in its warehouse rows.
  const leadCost = config.includeSalesCampaignLeads ? during.ad_cost : sumCostByType(duringCampaignAdRows, 'LEAD');
  const salesCost = sumCostByType(duringCampaignAdRows, 'SALES');
  const cpl = during.ad_conversions > 0 ? leadCost / during.ad_conversions : 0;
  const cplRankedProducts = allProducts.productRows
    .filter((row) => row.ad_cost > 0 && row.ad_conversions > 0)
    .map((row) => ({ product: row.product, cpl: row.ad_cost / row.ad_conversions }))
    .sort((a, b) => a.cpl - b.cpl);
  const cplRank = cplRankedProducts.findIndex((row) => row.product === config.product);

  // "Not applicable" means the product had no campaign of that type in the selected window;
  // it must not hide a real zero-result campaign. A Lead campaign with zero leads should show
  // 0 leads/CPL, and a Sales campaign with zero purchases should show $0 revenue/0 ROAS.
  const hasLeadCampaign = hasSpartacoCampaignType(duringCampaignAdRows, 'LEAD');
  const hasSalesCampaign = hasSpartacoCampaignType(duringCampaignAdRows, 'SALES');

  return {
    impressions: during.ad_impressions,
    clicks: during.ad_clicks,
    ctr: during.ad_impressions > 0 ? during.ad_clicks / during.ad_impressions : 0,
    cost: during.ad_cost,
    cpc: during.ad_clicks > 0 ? during.ad_cost / during.ad_clicks : 0,
    leads: during.ad_conversions,
    cpl,
    revenue: during.ad_revenue,
    purchases: during.ad_purchases,
    // Preserve the established Sales denominator, but use paid spend for lead-only returns.
    roas: config.paidRevenueSpendScope === 'all_paid'
      ? (during.ad_cost > 0 ? during.ad_revenue / during.ad_cost : 0)
      : salesCost > 0 ? during.ad_revenue / salesCost : during.ad_cost > 0 ? during.ad_revenue / during.ad_cost : 0,
    benchmarkCpl: config.includeSalesCampaignLeads ? null : benchmarkCpl,
    benchmarkProducts: comparableProducts.length,
    cplDelta: !config.includeSalesCampaignLeads && benchmarkCpl && cpl > 0 ? (cpl - benchmarkCpl) / benchmarkCpl : null,
    cplRank: !config.includeSalesCampaignLeads && cplRank >= 0 ? cplRank + 1 : null,
    hasLeadCampaign,
    hasSalesCampaign,
  };
}

function leadBucketForAd(row: WrapupAdRow, metaLeadCaptureType?: SpartacoWrapupConfig['metaLeadCaptureType']): Pick<LeadCaptureBreakdownRow, 'key' | 'label' | 'description'> {
  const campaign = (row.campaign_name ?? '').toLowerCase();
  const channel = (row.ad_channel ?? '').toLowerCase();
  const origem = (row.ad_origem ?? '').toLowerCase();

  if (channel.includes('meta') || origem.includes('meta') || campaign.includes('[lead]') && (campaign.includes('facebook') || channel.includes('meta'))) {
    if (metaLeadCaptureType === 'website') {
      return {
        key: 'meta_website_conversions',
        label: 'Meta Website Conversions',
        description: 'Website-driving Meta conversion campaign. CPL is based on tracked website conversions, not native instant-form leads.',
      };
    }
    if (metaLeadCaptureType === 'instant_form') {
      return {
        key: 'facebook_lead_ads',
        label: 'Facebook Lead Ads',
        description: 'Native Meta/Facebook lead forms: lower-friction and usually lower CPL.',
      };
    }
    if (campaign.includes('hot rodder') && campaign.includes('[website lead]')) {
      return {
        key: 'meta_website_conversions',
        label: 'Meta Website Conversions',
        description: 'Website-driving Meta conversion campaign, separated from the native Hot Rodder lead-form flight.',
      };
    }

    if (campaign.includes('evs rounding jaw')) {
      return {
        key: 'facebook_lead_ads',
        label: 'Meta Lead / Website Conversions',
        description: 'Combined Meta flight that transitioned from native lead forms to website-driving conversions during the campaign window.',
      };
    }

    if (campaign.includes('[website lead]') || campaign.includes('battery-powered tools hero-sla')) {
      return {
        key: 'facebook_lead_ads',
        label: 'Meta Website Conversions',
        description: 'Website-driving Meta conversion campaign. CPL is based on tracked website conversions, not native instant-form leads.',
      };
    }

    if (campaign.includes('distributor stock up') || campaign.includes('abm tree tools - landscaper')) {
      return {
        key: 'facebook_lead_ads',
        label: 'Meta Awareness / Traffic',
        description: 'Awareness/traffic-oriented Meta campaign. The source data shows reach and clicks, but no tracked leads or native-form conversions.',
      };
    }

    if (
      campaign.includes('utility pole maintenance') ||
      campaign.includes('rodders - select your rodder') ||
      campaign.includes('little buddy-telecom') ||
      campaign.includes('little buddy-electrical') ||
      campaign.includes('jameson aluminum poles') ||
      campaign.includes('jameson vine pullers') ||
      campaign.includes('hero alum poles') ||
      campaign.includes('tree tools-added value kit') ||
      campaign.includes('fiber driver- fiber driver with air boost') ||
      campaign.includes('hot-stick tree tools') ||
      campaign.includes('cable benders')
    ) {
      return {
        key: 'facebook_lead_ads',
        label: 'Meta Website Conversions',
        description: 'Website-driving Meta conversion campaign. CPL is based on tracked website conversions, not native instant-form leads.',
      };
    }

    return {
      key: 'facebook_lead_ads',
      label: 'Facebook Lead Ads',
      description: 'Native Meta/Facebook lead forms: lower-friction and usually lower CPL.',
    };
  }

  if (channel.includes('google') || origem.includes('google') || campaign.includes('p.max') || campaign.includes('[sales]')) {
    return {
      key: 'onsite_google_ads',
      label: 'On-site / Google Ads',
      description: 'Website-driving Google, PMax, search, or sales campaigns. Usually higher intent and higher CPL.',
    };
  }

  return {
    key: 'other_paid',
    label: 'Other Paid',
    description: 'Paid campaign rows that do not cleanly classify as Meta lead ads or on-site/search ads.',
  };
}

function buildLeadCaptureBreakdown(data: WrapupAdRow[], includeSalesCampaignLeads = false, metaLeadCaptureType?: SpartacoWrapupConfig['metaLeadCaptureType']): LeadCaptureBreakdownRow[] {
  const buckets = new Map<LeadCaptureBreakdownRow['key'], LeadCaptureBreakdownRow>();
  for (const row of data.filter((campaign) => campaign.type === 'LEAD' || includeSalesCampaignLeads)) {
    const bucket = leadBucketForAd(row, metaLeadCaptureType);
    const existing = buckets.get(bucket.key) ?? {
      ...bucket,
      impressions: 0,
      clicks: 0,
      cost: 0,
      leads: 0,
      cpl: null,
      campaigns: [],
    };
    existing.impressions += Number(row.ad_impressions) || 0;
    existing.clicks += Number(row.ad_clicks) || 0;
    existing.cost += Number(row.ad_cost) || 0;
    existing.leads += Number(row.ad_conversions) || 0;
    if (row.campaign_name && !existing.campaigns.includes(row.campaign_name)) existing.campaigns.push(row.campaign_name);
    buckets.set(bucket.key, existing);
  }

  return Array.from(buckets.values())
    .map((row) => ({ ...row, cpl: row.leads > 0 ? row.cost / row.leads : null }))
    .sort((a, b) => {
      const order = { facebook_lead_ads: 0, meta_website_conversions: 1, onsite_google_ads: 2, other_paid: 3 } as const;
      return order[a.key] - order[b.key];
    });
}

export function getSpartacoWrapups(): SpartacoWrapupConfig[] {
  const privateReports = getPrivateSpartacoWrapups();
  const all = [...SPARTACO_WRAPUPS, ...privateReports];
  if (new Set(all.map(report => report.slug)).size !== all.length) throw new Error('Invalid saved report configuration');
  return all;
}

export function getSpartacoWrapup(slug: string): SpartacoWrapupConfig | null {
  return getSpartacoWrapups().find((wrapup) => wrapup.slug === slug) ?? null;
}

// Fixed campaign windows are identical for dashboard and PDF. Reuse the same
// short-lived snapshot rather than repeating the full warehouse workload on click.
// Both callers authorize Spartaco access before invoking this tenant-specific loader.
// v7 invalidates snapshots that assigned reviewed social posts to legacy dates.
const cachedProductWrapup = unstable_cache(loadSpartacoProductWrapup, ['spartaco-product-wrapup-v7-native-social-dates'], { revalidate: 300 });
export async function fetchSpartacoProductWrapup(slug: string): Promise<SpartacoProductWrapup | null> {
  return cachedProductWrapup(slug);
}

export async function loadSpartacoProductWrapup(slug: string): Promise<SpartacoProductWrapup | null> {
  const config = getSpartacoWrapup(slug);
  if (!config) return null;
  validateGscPageSnapshot(config);


  const fullWindowParams = paramsFor(config, config.beforeStart, config.afterEnd);

  // Keep heavy product queries in small batches. Each fetch fans out internally, so starting
  // all report sources at once can exhaust the PDF-rendering function and trip the dashboard
  // error boundary before Chromium can print the requested campaign.
  const [beforeData, duringData] = await Promise.all([
    fetchSpartacoProductData(paramsFor(config, config.beforeStart, config.beforeEnd)),
    fetchSpartacoProductData(paramsFor(config, config.campaignStart, config.campaignEnd)),
  ]);
  const [afterData, fullWindowData] = await Promise.all([
    fetchSpartacoProductData(paramsFor(config, config.afterStart, config.afterEnd)),
    fetchSpartacoProductData(fullWindowParams),
  ]);

  const [emailBenchmark, emailDetails] = await Promise.all([
    buildEmailBenchmark(config),
    buildEmailDetails(config),
  ]);
  const metaAdsByBrand = await fetchSpartacoMetaAds({
    mode: 'ALL',
    params: fullWindowParams,
    campaignNames: config.campaignNames,
  });
  const [beforeLandingGa4, duringLandingGa4] = await Promise.all([
    fetchLandingPageGa4Rows(config, config.beforeStart, config.beforeEnd),
    fetchLandingPageGa4Rows(config, config.campaignStart, config.campaignEnd),
  ]);
  const [afterLandingGa4, fullWindowLandingGa4] = await Promise.all([
    fetchLandingPageGa4Rows(config, config.afterStart, config.afterEnd),
    fetchLandingPageGa4Rows(config, config.beforeStart, config.afterEnd),
  ]);
  const [beforeSocial, duringSocial, afterSocial, fullWindowSocial] = await Promise.all([
    fetchWrapupSocialRows(config, config.beforeStart, config.beforeEnd),
    fetchWrapupSocialRows(config, config.campaignStart, config.campaignEnd),
    fetchWrapupSocialRows(config, config.afterStart, config.afterEnd),
    fetchWrapupSocialRows(config, config.beforeStart, config.afterEnd),
  ]);
  const [beforeGsc, duringGsc, afterGsc, fullWindowGsc] = await Promise.all([
    fetchWrapupGscRows(config, config.beforeStart, config.beforeEnd),
    fetchWrapupGscRows(config, config.campaignStart, config.campaignEnd),
    fetchWrapupGscRows(config, config.afterStart, config.afterEnd),
    fetchWrapupGscRows(config, config.beforeStart, config.afterEnd),
  ]);
  const duringCampaignAdRows = await fetchCampaignAdRows(config, config.campaignStart, config.campaignEnd);
  const leadCaptureBreakdown = buildLeadCaptureBreakdown(duringCampaignAdRows, config.includeSalesCampaignLeads, config.metaLeadCaptureType);

  const duringCampaignAdSummary = summarizeCampaignAdRows(
    duringCampaignAdRows,
    config.includeLeadCampaignPurchases,
    config.includeSalesCampaignLeads,
  );
  const before = { ...zeroPaidMetrics(withExactGsc(withExactSocial(withLandingPageGa4(beforeData.summary, beforeLandingGa4), beforeSocial), beforeGsc)), ...pageMetrics(config, config.beforeStart, config.beforeEnd) };
  const during = { ...withEmailDetails(withCampaignAdSummary(withExactGsc(withExactSocial(withLandingPageGa4(duringData.summary, duringLandingGa4), duringSocial), duringGsc), duringCampaignAdSummary), emailDetails), ...pageMetrics(config, config.campaignStart, config.campaignEnd) };
  const after = { ...zeroPaidMetrics(withExactGsc(withExactSocial(withLandingPageGa4(afterData.summary, afterLandingGa4), afterSocial), afterGsc)), ...pageMetrics(config, config.afterStart, config.afterEnd) };
  const campaignPaidTrafficRows = buildCampaignPaidTrafficRows(duringCampaignAdRows, config.includeSalesCampaignLeads);
  const sourceMediumRows = buildComprehensiveSourceMediumRows(duringLandingGa4, campaignPaidTrafficRows);
  const paidOverview = await buildPaidOverview(config, during, duringCampaignAdRows);
  const fullWindowTimeSeries = withExactEmailTimeSeries(zeroPaidMetricsOutsideCampaign(fillTimeSeriesWindow(
    fullWindowData.timeSeries,
    fullWindowData.timeSeriesGrain,
    config.beforeStart,
    config.afterEnd
  ), config, fullWindowData.timeSeriesGrain), emailDetails, config, fullWindowData.timeSeriesGrain);
  const landingPageGa4TimeSeries = buildLandingPageGa4TimeSeries(fullWindowLandingGa4, fullWindowData.timeSeriesGrain);
  const metaAds = config.paidMetricsSource === 'meta_ad_filter'
    ? (metaAdsByBrand[config.brand] ?? []).filter((ad) => (
      includesAny(ad.adName, config.metaAdNameIncludes)
        && includesAny(ad.adsetName, config.metaAdsetNameIncludes)
    ))
    : (metaAdsByBrand[config.brand] ?? []);

  const beforeSourceAvailability: ProductChannelSourceAvailability = {
    ...beforeData.sourceAvailability,
    paid: false,
    website: beforeLandingGa4.length > 0,
    social: beforeSocial === null ? beforeData.sourceAvailability.social : beforeSocial.length > 0,
  };
  const duringSourceAvailability: ProductChannelSourceAvailability = {
    ...duringData.sourceAvailability,
    paid: config.paidMetricsSource === 'meta_ad_filter' ? metaAds.length > 0 : duringCampaignAdRows.length > 0,
    website: duringLandingGa4.length > 0,
    email: emailDetails.length > 0,
    social: duringSocial === null ? duringData.sourceAvailability.social : duringSocial.length > 0,
  };
  const afterSourceAvailability: ProductChannelSourceAvailability = {
    ...afterData.sourceAvailability,
    paid: false,
    website: afterLandingGa4.length > 0,
    social: afterSocial === null ? afterData.sourceAvailability.social : afterSocial.length > 0,
  };

  return {
    config,
    periods: [
      { key: 'before', label: '4w Before', start: config.beforeStart, end: config.beforeEnd, summary: before, salesSpend: 0, sourceAvailability: beforeSourceAvailability },
      { key: 'during', label: 'Campaign Period', start: config.campaignStart, end: config.campaignEnd, summary: during, salesSpend: config.paidRevenueSpendScope === 'all_paid' ? during.ad_cost : sumCostByType(duringCampaignAdRows, 'SALES'), sourceAvailability: duringSourceAvailability },
      { key: 'after', label: '4w After', start: config.afterStart, end: config.afterEnd, summary: after, salesSpend: 0, sourceAvailability: afterSourceAvailability },
    ],
    fullWindowTimeSeries: withNativePageGscTimeSeries(config, mergeExactGscTimeSeries(
      mergeExactSocialTimeSeries(
        mergeLandingPageGa4TimeSeries(withExactCampaignPaidTimeSeries(fullWindowTimeSeries, duringCampaignAdRows, config, fullWindowData.timeSeriesGrain), landingPageGa4TimeSeries),
        fullWindowSocial,
        fullWindowData.timeSeriesGrain,
      ),
      fullWindowGsc,
      fullWindowData.timeSeriesGrain,
    ), fullWindowData.timeSeriesGrain),
    fullWindowTimeSeriesGrain: fullWindowData.timeSeriesGrain,
    sourceMediumRows,
    emailDetails: emailDetails.slice(0, 6),
    metaAds,
    outcomeAttribution: buildOutcomeAttribution(duringData, during, sourceMediumRows),
    leadCaptureBreakdown,
    emailBenchmark,
    paidOverview,
    gscLift: {
      duringVsBeforeImpressions: pctChange(during.gsc_impressions, before.gsc_impressions),
      afterVsDuringImpressions: pctChange(after.gsc_impressions, during.gsc_impressions),
      duringVsBeforeClicks: pctChange(during.gsc_clicks, before.gsc_clicks),
      afterVsDuringClicks: pctChange(after.gsc_clicks, during.gsc_clicks),
      duringVsBeforeKeywords: pctChange(during.gsc_keywords_ranked, before.gsc_keywords_ranked),
      afterVsDuringKeywords: pctChange(after.gsc_keywords_ranked, during.gsc_keywords_ranked),
    },
  };
}
