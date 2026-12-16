import { classifyIndustrySubmission, type IndustryEvidence } from './duroline-buyer-fit.ts';

export type AnnualPurchaseEvidence = {
  annualLineSetPurchases?: string | null;
  annualLineSetEvidenceAvailable?: boolean;
};
export type AnnualPurchaseBucket = 'under50' | '50to150' | '150plus' | 'missing' | 'unrecognized';
/** Exact option variants only. Overlapping native option labels remain exclusive, not numeric estimates. */
export function normalizeAnnualPurchases(answer?: string | null): AnnualPurchaseBucket {
  const value = (answer ?? '').toLowerCase().trim().replace(/[‐‑‒–—−]/g, '-').replace(/\s+/g, ' ')
    .replace(/\s*(?:line\s*sets?|linesets?)\b/g, '').replace(/\s*(?:per year|a year|annually|annual|yearly)\s*$/, '').trim();
  if (!value) return 'missing';
  if (/^(?:<\s*50|less than 50|under 50|0\s*-\s*49)$/.test(value)) return 'under50';
  if (/^50\s*(?:-|to)\s*150$/.test(value)) return '50to150';
  if (/^(?:150\s*\+|150 or more|more than 150|over 150|>\s*150)$/.test(value)) return '150plus';
  return 'unrecognized';
}
const share = (count: number, total: number) => total > 0 ? count / total * 100 : null;

export function summarizeAnnualPurchases(leads: ReadonlyArray<AnnualPurchaseEvidence>) {
  const buckets = { under50: 0, '50to150': 0, '150plus': 0 };
  let missing = 0, unavailable = 0, unrecognized = 0;
  for (const lead of leads) {
    if (lead.annualLineSetEvidenceAvailable !== true) { unavailable++; continue; }
    const bucket = normalizeAnnualPurchases(lead.annualLineSetPurchases);
    if (bucket === 'missing') missing++;
    else if (bucket === 'unrecognized') unrecognized++;
    else buckets[bucket]++;
  }
  const recognized = buckets.under50 + buckets['50to150'] + buckets['150plus'];
  const fiftyPlus = buckets['50to150'] + buckets['150plus'];
  return { total: leads.length, buckets, recognized, answered: recognized + unrecognized, missing, unavailable, unrecognized, fiftyPlus,
    fiftyPlusRespondentPercentage: share(fiftyPlus, recognized), fiftyPlusCohortPercentage: share(fiftyPlus, leads.length) };
}

export function summarizeCompanyEmailSignals(leads: ReadonlyArray<IndustryEvidence>) {
  let signal = 0, unavailable = 0;
  for (const lead of leads) {
    const evidence = classifyIndustrySubmission(lead);
    if (!evidence.full && !evidence.legacy) unavailable++;
    if (evidence.demandHits.some(hit => ['company', 'companyName', 'email'].includes(hit.field) && hit.categories.includes('direct'))) signal++;
  }
  return { total: leads.length, signal, unavailable, percentage: share(signal, leads.length) };
}

/** Three equal calendar-day windows; latest includes the partial evaluated UTC day. */
export function buildNinetyDayTrend(leads: ReadonlyArray<{ createdAt: string | null }>, evaluatedAt: string) {
  const anchor = Date.parse(evaluatedAt);
  const windows: Array<{ start: string; end: string; count: number }> = [];
  if (!Number.isFinite(anchor)) return { windows, total: 0, changePercentage: null };
  const day = 86_400_000;
  const today = Math.floor(anchor / day) * day;
  for (let index = 0; index < 3; index++) {
    const start = today - (89 - index * 30) * day;
    const end = start + 30 * day;
    const count = leads.filter(lead => {
      const created = lead.createdAt ? Date.parse(lead.createdAt) : NaN;
      return created >= start && created < end && created <= anchor;
    }).length;
    windows.push({ start: new Date(start).toISOString().slice(0, 10), end: new Date(end - day).toISOString().slice(0, 10), count });
  }
  const previous = windows[1].count;
  return { windows, total: windows.reduce((sum, window) => sum + window.count, 0),
    changePercentage: previous > 0 ? (windows[2].count - previous) / previous * 100 : null };
}
