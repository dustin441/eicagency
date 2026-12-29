import 'server-only';
import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import { gscPageSnapshotSchema, validateGscPageSnapshot } from '@/lib/spartaco-gsc-page-snapshot';
import { ga4ExcludedRowSchema, validateGa4ExcludedRows } from '@/lib/spartaco-ga4-row-exclusions';
import type { SpartacoWrapupConfig } from './spartaco-product-wrapups';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});
const text = z.string().min(1);
const schema = z.array(z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  brand: z.enum(['Huskie', 'Jameson', 'Ronin']),
  product: text,
  parentProduct: text,
  campaignGroupName: text,
  campaignNames: z.array(text).min(1),
  sourceMediumPagePaths: z.array(z.string().startsWith('/')).min(1),
  ga4ExcludedRows: z.array(ga4ExcludedRowSchema).optional(),
  gscPageUrls: z.array(z.string().url()).optional(),
  gscPageMetricsSnapshot: gscPageSnapshotSchema.optional(),
  campaignStart: date, campaignEnd: date,
  beforeStart: date, beforeEnd: date,
  afterStart: date, afterEnd: date,
  status: z.enum(['Ready for Review', 'Draft']),
  executiveSummary: text,
  canClaim: z.array(text), cannotClaim: z.array(text),
  recommendations: z.array(text), caveats: z.array(text),
  emailSearchTerms: z.array(text).optional(),
  socialProductNames: z.array(text).min(1).optional(),
  // Empty is deliberate: no verified posts, never fall back to product labels.
  socialPostIds: z.array(z.string().min(1).max(256).regex(/^\S+$/))
    .max(500).refine(ids => new Set(ids).size === ids.length).optional(),
  socialPostDates: z.record(z.string(), date).optional(),
  paidMetricsSource: z.enum(['campaign', 'campaign_with_meta_ads']).optional(),
  includeLeadCampaignPurchases: z.boolean().optional(),
  includeSalesCampaignLeads: z.boolean().optional(),
  paidConversionType: z.literal('checkout').optional(),
  metaLeadCaptureType: z.enum(['website', 'instant_form']).optional(),
  paidRevenueSpendScope: z.literal('all_paid').optional(),
}).strict().refine(report =>
  report.beforeStart <= report.beforeEnd && report.beforeEnd < report.campaignStart &&
  report.campaignStart <= report.campaignEnd && report.campaignEnd < report.afterStart &&
  report.afterStart <= report.afterEnd,
).superRefine((report, ctx) => {
  // A partial map is allowed: missing IDs retain their stored date. Extra IDs
  // and maps without an explicit selection fail closed, never broaden scope.
  if (report.socialPostDates !== undefined && (report.socialPostIds === undefined ||
    Object.keys(report.socialPostDates).some(id => !report.socialPostIds!.includes(id)))) {
    ctx.addIssue({ code: 'custom', message: 'Invalid private social publication dates' });
  }
  try { validateGa4ExcludedRows(report); } catch {
    ctx.addIssue({ code: 'custom', message: 'Invalid private GA4 row exclusions' });
  }
  try { validateGscPageSnapshot(report); } catch {
    ctx.addIssue({ code: 'custom', message: 'Invalid private GSC page snapshot' });
  }
})).max(100);

let cachedRaw: string | undefined;
let cachedReports: SpartacoWrapupConfig[] | undefined;

/** Private server configuration, read only after the route's client authorization. */
export function getPrivateSpartacoWrapups(): SpartacoWrapupConfig[] {
  const raw = process.env.SPARTACO_PRIVATE_WRAPUPS_JSON;
  if (!raw) return [];
  if (raw === cachedRaw && cachedReports) return cachedReports;
  try {
    let json = raw;
    if (raw.startsWith('gzip-base64:')) {
      const encoded = raw.slice('gzip-base64:'.length);
      // Buffer's decoder is permissive, so require canonical padded base64.
      if (!encoded || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new Error();
      const compressed = Buffer.from(encoded, 'base64');
      if (compressed.toString('base64') !== encoded) throw new Error();
      json = gunzipSync(compressed, { maxOutputLength: 1024 * 1024 }).toString('utf8');
    }
    const reports = schema.parse(JSON.parse(json));
    if (new Set(reports.map(report => report.slug)).size !== reports.length) throw new Error();
    cachedRaw = raw;
    cachedReports = reports;
    return reports;
  } catch {
    // Neither the underlying parser exception nor client data may enter logs.
    throw new Error('Invalid private saved report configuration');
  }
}
