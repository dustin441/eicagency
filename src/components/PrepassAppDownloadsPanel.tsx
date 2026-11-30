import { fmtNumber } from '@/lib/utils';
import type { AppDownloads } from '@/services/prepass-app-downloads';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const change = (cur: number, prev: number) => (prev > 0 ? `${cur >= prev ? '+' : ''}${(((cur - prev) / prev) * 100).toFixed(0)}% vs previous` : null);

export default function PrepassAppDownloadsPanel({ data }: { data: AppDownloads | null }) {
  if (!data) return null;
  const c = data.current;
  const p = data.previous;
  // Real Play Store downloads come from the Google app campaign (its conversion action is "Download Google Play").
  // The app extension's "conversions" are phone calls and web leads Google credits to that extension, not downloads.
  const downloads = c.campaignConversions;
  const prevDownloads = p.campaignConversions;
  const spend = c.extensionSpend + c.campaignSpend + c.metaSpend;
  const prevSpend = p.extensionSpend + p.campaignSpend + p.metaSpend;
  if (downloads === 0 && spend === 0 && c.lpLeads === 0) return null;
  const cpd = downloads > 0 ? c.campaignSpend : null;

  const tiles = [
    { label: 'Play Store downloads from ads', value: fmtNumber(downloads), note: change(downloads, prevDownloads) ?? 'Google app campaign, conversion action Download Google Play' },
    { label: 'App ad spend', value: money(spend), note: change(spend, prevSpend) ?? 'Google extension, Google app campaign, Meta app retargeting' },
    { label: 'Cost per Play download', value: cpd !== null ? `$${(cpd / downloads).toFixed(2)}` : '—', note: 'Google app campaign spend divided by its downloads' },
    { label: 'Leads from the app landing page', value: fmtNumber(c.lpLeads), note: change(c.lpLeads, p.lpLeads) ?? `${c.lpMqls} MQL, ${c.lpSqls} SQL, ${c.lpWon} closed won in the period` },
  ];

  const rows = [
    { name: 'Google app campaign (Android)', spend: c.campaignSpend, clicks: c.campaignClicks, results: c.campaignConversions, note: 'Play Store downloads' },
    { name: 'Google app extension (on search ads)', spend: c.extensionSpend, clicks: c.extensionClicks, results: c.extensionDownloads, note: 'calls and web leads Google credits to it, not downloads' },
    { name: 'Meta app download retargeting', spend: c.metaSpend, clicks: c.metaClicks, results: null, note: '' },
  ];

  return (
    <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-gray-950">Mobile app downloads</h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-gray-500">
        Play Store downloads reported by Google Ads for the app campaign, with the spend behind them. These are ad-platform counts, not people matched to Marketo. Closed won from app signups is on the Sales Overview tab (Online Enrollment).
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl border border-gray-100 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{x.label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-950">{x.value}</p>
            <p className="mt-1 text-xs text-gray-500">{x.note}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="py-2 pr-3 font-semibold">Source</th>
              <th className="py-2 pr-3 text-right font-semibold">Spend</th>
              <th className="py-2 pr-3 text-right font-semibold">Clicks</th>
              <th className="py-2 text-right font-semibold">Results</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-gray-50">
                <td className="py-2 pr-3 text-gray-800">{r.name}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{money(r.spend)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtNumber(r.clicks)}</td>
                <td className="py-2 text-right tabular-nums">{r.results === null ? 'not reported' : fmtNumber(r.results)}{r.note ? <span className="block text-[11px] font-normal text-gray-500">{r.note}</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
