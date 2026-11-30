import { fmtNumber } from '@/lib/utils';
import type { AppDownloads } from '@/services/prepass-app-downloads';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const change = (cur: number, prev: number) => (prev > 0 ? `${cur >= prev ? '+' : ''}${(((cur - prev) / prev) * 100).toFixed(0)}% vs previous` : null);

export default function PrepassAppDownloadsPanel({ data }: { data: AppDownloads | null }) {
  if (!data) return null;
  const c = data.current;
  const p = data.previous;
  // Downloads are the Google app extension's count, the same definition the original dashboard used.
  // The app campaign's "conversions" can include in-app actions, so it is shown separately and not added in.
  const downloads = c.extensionDownloads;
  const prevDownloads = p.extensionDownloads;
  const spend = c.extensionSpend + c.campaignSpend + c.metaSpend;
  const prevSpend = p.extensionSpend + p.campaignSpend + p.metaSpend;
  if (downloads === 0 && spend === 0 && c.lpLeads === 0) return null;
  const cpd = downloads > 0 ? c.extensionSpend : null;

  const tiles = [
    { label: 'Downloads from ads', value: fmtNumber(downloads), note: change(downloads, prevDownloads) ?? 'Downloads reported by the Google app extension' },
    { label: 'App ad spend', value: money(spend), note: change(spend, prevSpend) ?? 'Google extension, Google app campaign, Meta app retargeting' },
    { label: 'Cost per download', value: cpd !== null ? `$${(cpd / downloads).toFixed(2)}` : '—', note: 'App extension spend divided by its downloads' },
    { label: 'Leads from the app landing page', value: fmtNumber(c.lpLeads), note: change(c.lpLeads, p.lpLeads) ?? `${c.lpMqls} MQL, ${c.lpSqls} SQL, ${c.lpWon} closed won in the period` },
  ];

  const rows = [
    { name: 'Google app extension (on search campaigns)', spend: c.extensionSpend, clicks: c.extensionClicks, results: c.extensionDownloads, label: 'downloads' },
    { name: 'Google app campaign (Android), conversions may include in-app actions', spend: c.campaignSpend, clicks: c.campaignClicks, results: c.campaignConversions, label: 'conversions' },
    { name: 'Meta app download retargeting', spend: c.metaSpend, clicks: c.metaClicks, results: null, label: '' },
  ];

  return (
    <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-gray-950">Mobile app downloads</h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-gray-500">
        Downloads reported by Google Ads, with the spend behind them. These are ad-platform counts, not people matched to Marketo. Closed won from app signups is on the Sales Overview tab (Online Enrollment).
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
              <th className="py-2 text-right font-semibold">Downloads</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-gray-50">
                <td className="py-2 pr-3 text-gray-800">{r.name}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{money(r.spend)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtNumber(r.clicks)}</td>
                <td className="py-2 text-right tabular-nums">{r.results === null ? 'not reported' : fmtNumber(r.results)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
