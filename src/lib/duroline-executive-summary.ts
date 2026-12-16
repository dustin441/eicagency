import type { DurolinePipelineSnapshot } from './duroline-pipeline-types';
import { summarizeBuyerFit } from './duroline-buyer-fit';
import { summarizeAnnualPurchases } from './duroline-sales-presentation';

const DAY = 86_400_000;
const percent = (count: number, total: number) => total > 0 ? count / total * 100 : null;

/** A single fixed UTC cohort drives every executive metric and every plotted day. */
export function buildDurolineExecutiveSummary(snapshot: DurolinePipelineSnapshot, evaluatedAt: string) {
  const anchor = Date.parse(evaluatedAt);
  const valid = Number.isFinite(anchor);
  const today = valid ? Math.floor(anchor / DAY) * DAY : NaN;
  const lower = today - 89 * DAY;
  const days = valid ? Array.from({ length: 90 }, (_, i) => ({ date: new Date(lower + i * DAY).toISOString().slice(0, 10), leads: 0 })) : [];
  const cohort = valid ? snapshot.leads.filter(lead => {
    if (!lead.createdAt) return false;
    const created = Date.parse(lead.createdAt);
    return Number.isFinite(created) && created >= lower && created <= anchor;
  }) : [];
  for (const lead of cohort) days[Math.floor((Date.parse(lead.createdAt!) - lower) / DAY)].leads++;
  const fit = summarizeBuyerFit(cohort);
  const annual = summarizeAnnualPurchases(cohort);
  const deals = new Map(snapshot.deals.map(deal => [deal.id, deal]));
  const matchedIds = new Set<number>();
  let matchedLeadCount = 0;
  for (const lead of cohort) {
    if (lead.matchStatus !== 'matched') continue;
    const ids = [...new Set(lead.mmcDealIds)].filter(id => deals.get(id)?.matchStatus === 'matched');
    if (ids.length) matchedLeadCount++;
    for (const id of ids) matchedIds.add(id);
  }
  return {
    valid,
    start: days[0]?.date ?? '', end: days.at(-1)?.date ?? '', days,
    totalLeads: cohort.length, activeDays: days.filter(day => day.leads > 0).length,
    mqlCount: fit.potentialTrade, mqlPercentage: fit.potentialTradePercentage,
    purchase: {
      under50: percent(annual.buckets.under50, annual.recognized),
      from50to150: percent(annual.buckets['50to150'], annual.recognized),
      over150: percent(annual.buckets['150plus'], annual.recognized),
      under50Count: annual.buckets.under50, from50to150Count: annual.buckets['50to150'], over150Count: annual.buckets['150plus'],
      respondents: annual.recognized, fiftyPlusCount: annual.fiftyPlus,
      fiftyPlusPercentage: annual.fiftyPlusRespondentPercentage,
      missing: annual.missing, unavailable: annual.unavailable, unrecognized: annual.unrecognized,
    },
    matchedWonDeals: [...matchedIds].filter(id => deals.get(id)?.salesState === 'won').length,
    matchedLeadCount,
  };
}
