'use client';

import React, { useState, useTransition } from 'react';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts';
import {
  DollarSign, MousePointer2, Eye, Target,
  TrendingDown, ArrowUpRight, ArrowDownRight, Phone, FileText,
  BarChart2, Clock, ChevronDown, Pencil, Smartphone, Info,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import FilterBar from '@/components/FilterBar';
import TrendChart from '@/components/TrendChart';
import { MetaAdPreviews, GoogleAdPreviews } from '@/components/AdPreviews';
import ChannelTable from '@/components/ChannelTable';
import FleetSizeTable from '@/components/FleetSizeTable';
import type { FocusStats } from '@/services/analytics';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt$(n: number) { return `$${Math.round(n).toLocaleString()}`; }
function fmtN(n: number) { return Math.round(n).toLocaleString(); }
function pct(curr: number, prev: number) {
  if (prev === 0) return curr > 0 ? '+100%' : '0%';
  const c = ((curr - prev) / prev) * 100;
  return `${c >= 0 ? '+' : ''}${c.toFixed(1)}%`;
}
function up(curr: number, prev: number) { return curr >= prev; }
function fmtDateRange(start: string, end: string) {
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  const s = new Date(start + 'T12:00:00').toLocaleDateString('en-US', opts);
  const e = new Date(end   + 'T12:00:00').toLocaleDateString('en-US', opts);
  return `${s} – ${e}`;
}

const FOCUS_LABELS: Record<string, string> = {
  SMB: 'SMB Segments',
  ABM: 'ABM Focus',
  FD360: 'FD360 Campaigns',
};

// ─── Budget Pacing Bar ────────────────────────────────────────────────────────

function BudgetEdit({
  current,
  focus,
  updateBudget,
}: {
  current: number;
  focus: string;
  updateBudget: (focus: string, budget: number) => Promise<{ error?: string }>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(current));
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const save = () => {
    const budget = Number(value.replace(/[^0-9.]/g, ''));
    if (!budget || budget <= 0) {
      setError('Enter a valid budget');
      return;
    }
    setError('');
    startTransition(async () => {
      const res = await updateBudget(focus, budget);
      if (res.error) setError(res.error);
      else setEditing(false);
    });
  };

  if (!editing) {
    return (
      <button
        onClick={() => { setValue(String(current)); setEditing(true); }}
        className="ml-1 text-gray-400 hover:text-brand-forest transition-colors"
        title="Edit budget"
      >
        <Pencil size={13} />
      </button>
    );
  }

  return (
    <span className="ml-2 inline-flex items-center gap-1 align-middle">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="w-24 rounded-lg border border-gray-200 px-2 py-1 text-sm font-semibold text-brand-dark tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-forest/20"
        inputMode="decimal"
        autoFocus
      />
      <button
        onClick={save}
        disabled={pending}
        className="rounded-lg bg-brand-forest px-2 py-1 text-xs font-bold text-white disabled:opacity-50"
      >
        {pending ? 'Saving…' : 'Save'}
      </button>
      <button onClick={() => setEditing(false)} className="text-xs font-semibold text-gray-400 hover:text-gray-600">Cancel</button>
      {error && <span className="text-xs font-semibold text-red-500">{error}</span>}
    </span>
  );
}

export function BudgetPacing({ d, isAdmin, updateBudget }: { d: Pick<FocusStats, 'focus' | 'budget' | 'googleBudgetSpent' | 'metaBudgetSpent' | 'stackadaptBudgetSpent'>; isAdmin: boolean; updateBudget?: (focus: string, budget: number) => Promise<{ error?: string }> }) {
  const totalSpent  = d.googleBudgetSpent + d.metaBudgetSpent + d.stackadaptBudgetSpent;
  const pctUsed     = d.budget > 0 ? (totalSpent / d.budget) * 100 : 0;
  const barPct      = Math.min(pctUsed, 100);
  const overage     = totalSpent - d.budget;          // positive = over, negative = under
  const isOver      = overage > 0;

  const now          = new Date();
  const monthName    = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const daysInMonth  = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth   = now.getDate() - 1; // yesterday — today's data not yet synced
  const expectedPct  = (dayOfMonth / daysInMonth) * 100;
  const expectedSpend = d.budget * (expectedPct / 100);
  const pacingDelta  = totalSpent - expectedSpend;    // positive = ahead of pace
  const onPace       = Math.abs(pacingDelta) <= d.budget * 0.02; // within 2% of the monthly budget

  // Bar color: red if over budget, orange if >90% of expected, green otherwise
  const barColor = isOver
    ? 'bg-red-500'
    : pctUsed > expectedPct + 10
    ? 'bg-brand-orange'
    : 'bg-brand-forest';

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Budget Pacing</p>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">{monthName} · Day {dayOfMonth} of {daysInMonth}</p>
          <p className="text-xs text-gray-500 mt-1">Current month through yesterday · All channels · Independent of date and channel filters</p>
        </div>
        {/* Pacing badge: against where spend should be by yesterday, not against the whole month's budget */}
        <div className={cn(
          'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold',
          isOver ? 'bg-red-50 text-red-600' : onPace ? 'bg-emerald-50 text-emerald-700' : pacingDelta > 0 ? 'bg-orange-50 text-brand-orange' : 'bg-amber-50 text-amber-800'
        )}>
          {isOver || pacingDelta > 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
          {isOver ? `Over budget by ${fmt$(Math.abs(overage))}` : onPace ? 'On pace' : pacingDelta > 0 ? `Ahead of pace by ${fmt$(pacingDelta)}` : `Behind pace by ${fmt$(Math.abs(pacingDelta))}`}
        </div>
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-3 gap-4 mb-5">
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Monthly Budget</p>
          <p className="text-xl font-bold text-brand-dark tabular-nums">
            {fmt$(d.budget)}
            {isAdmin && updateBudget && <BudgetEdit current={d.budget} focus={d.focus} updateBudget={updateBudget} />}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Spent (MTD)</p>
          <p className="text-xl font-bold text-brand-dark tabular-nums">{fmt$(totalSpent)}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Remaining</p>
          <p className={cn('text-xl font-bold tabular-nums', isOver ? 'text-red-500' : 'text-emerald-600')}>
            {isOver ? `−${fmt$(Math.abs(overage))}` : fmt$(d.budget - totalSpent)}
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="relative h-3 bg-gray-100 rounded-full overflow-visible mb-1">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${barPct}%` }}
          transition={{ duration: 1, ease: 'easeOut' }}
          className={cn('h-full rounded-full', barColor)}
        />
        {/* Expected pace marker */}
        <div
          className="absolute -top-1 bottom-0 w-0.5 h-5 bg-gray-400 rounded-full"
          style={{ left: `${Math.min(expectedPct, 100)}%` }}
          title={`On-pace target: ${fmt$(expectedSpend)}`}
        />
      </div>
      <div className="flex justify-between text-xs text-gray-400 mt-2 mb-4">
        <span className="tabular-nums">{pctUsed.toFixed(1)}% used</span>
        <div className="flex items-center gap-1">
          <span className="inline-block w-2 h-2 bg-gray-400 rounded-full" />
          <span>On-pace target: {fmt$(expectedSpend)} ({expectedPct.toFixed(0)}%)</span>
        </div>
        <span className={cn('font-semibold tabular-nums', pacingDelta > 0 ? 'text-brand-orange' : 'text-emerald-600')}>
          {pacingDelta > 0 ? '+' : ''}{fmt$(pacingDelta)} vs pace
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gray-50 rounded-xl p-3">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Google Spend</p>
          <p className="text-base font-bold text-brand-dark tabular-nums">{fmt$(d.googleBudgetSpent)}</p>
          {d.budget > 0 && (
            <p className="text-xs text-gray-400 mt-0.5">{((d.googleBudgetSpent / d.budget) * 100).toFixed(1)}% of budget</p>
          )}
        </div>
        <div className="bg-gray-50 rounded-xl p-3">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Meta Spend</p>
          <p className="text-base font-bold text-brand-dark tabular-nums">{fmt$(d.metaBudgetSpent)}</p>
          {d.budget > 0 && (
            <p className="text-xs text-gray-400 mt-0.5">{((d.metaBudgetSpent / d.budget) * 100).toFixed(1)}% of budget</p>
          )}
        </div>
        <div className="bg-gray-50 rounded-xl p-3">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">StackAdapt Spend</p>
          <p className="text-base font-bold text-brand-dark tabular-nums">{fmt$(d.stackadaptBudgetSpent)}</p>
          {d.budget > 0 && (
            <p className="text-xs text-gray-400 mt-0.5">{((d.stackadaptBudgetSpent / d.budget) * 100).toFixed(1)}% of budget</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  name, value, change, isUp, icon: Icon, color, delay, neutral,
}: {
  name: string; value: string; change: string; isUp: boolean;
  icon: React.ComponentType<{ className?: string }>; color: string; delay: number;
  neutral?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-xl hover:scale-[1.02] transition-all group"
    >
      <div className="flex items-center justify-between mb-4">
        <div className={cn('p-2 rounded-xl bg-gray-50 group-hover:scale-110 transition-transform', color)}>
          <Icon className="w-5 h-5" />
        </div>
        {change !== '—' ? (
          <div className={cn(
            'flex items-center text-xs font-bold px-2 py-1 rounded-full',
            neutral ? 'bg-gray-100 text-gray-500' :
            isUp ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
          )}>
            {!neutral && (isUp ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />)}
            {change}
          </div>
        ) : (
          <span className="text-xs text-gray-300 font-semibold">—</span>
        )}
      </div>
      <div className="text-2xl font-bold text-brand-dark mb-1 tabular-nums">{value}</div>
      <div className="text-xs font-medium text-gray-400 uppercase tracking-widest">{name}</div>
    </motion.div>
  );
}

// ─── Cost Efficiency Row ───────────────────────────────────────────────────────

function cpDelta(currSpend: number, currUnits: number, prevSpend: number, prevUnits: number): { label: string; isImprovement: boolean } | null {
  if (currUnits === 0 || prevUnits === 0) return null;
  const curr = currSpend / currUnits;
  const prev = prevSpend / prevUnits;
  if (prev === 0) return null;
  const pct = ((curr - prev) / prev) * 100;
  // For cost-per metrics, down = good (green), up = bad (red)
  return { label: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`, isImprovement: pct < 0 };
}

function countDelta(curr: number, prev: number) {
  if (prev === 0) return null;
  const p = ((curr - prev) / prev) * 100;
  return { label: `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`, isUp: p >= 0 };
}

function CostEfficiency({ d }: { d: FocusStats }) {
  const MQL_GOALS: Record<string, number> = { SMB: 65, ABM: 200, FD360: 125 };
  const metrics = [
    {
      label: 'Cost Per Lead',
      cost: d.platformConversions > 0 ? d.totalSpend / d.platformConversions : null,
      count: d.platformConversions,
      prevCount: d.prevConversions,
      countLabel: 'Leads',
      delta: cpDelta(d.totalSpend, d.platformConversions, d.prevSpend, d.prevConversions),
      goal: undefined as number | undefined,
    },
    {
      label: 'Cost Per MQL',
      cost: d.totalMqls > 0 ? d.totalSpend / d.totalMqls : null,
      count: d.totalMqls,
      prevCount: d.prevMqls,
      countLabel: 'MQLs',
      delta: cpDelta(d.totalSpend, d.totalMqls, d.prevSpend, d.prevMqls),
      goal: MQL_GOALS[d.focus],
    },
    {
      label: 'Cost Per SQL',
      cost: d.totalSqls > 0 ? d.totalSpend / d.totalSqls : null,
      count: d.totalSqls,
      prevCount: d.prevSqls,
      countLabel: 'SQLs',
      delta: cpDelta(d.totalSpend, d.totalSqls, d.prevSpend, d.prevSqls),
      goal: undefined as number | undefined,
    },
    {
      label: 'Cost Per Won',
      cost: d.totalWon > 0 ? d.totalSpend / d.totalWon : null,
      count: d.totalWon,
      prevCount: d.prevWon,
      countLabel: 'Won',
      delta: cpDelta(d.totalSpend, d.totalWon, d.prevSpend, d.prevWon),
      goal: undefined as number | undefined,
    },
  ];

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-center gap-3 mb-4">
        <h3 className="text-base font-bold text-brand-dark">Cost Efficiency</h3>
        {d.focus === 'ABM' && (
          <span className="text-xs text-gray-400 font-medium">MQL / SQL / Won: Fleets 101–500 and 500+; selected-period ABM form cohort; lifetime stage membership; all channels (independent of channel filter). Spend follows the selected channel.</span>
        )}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => {
          const isWon = m.label === 'Cost Per Won';
          return (
          <div key={m.label} className={cn('rounded-2xl p-5 flex flex-col gap-3', isWon ? 'bg-brand-forest/5 border-2 border-brand-forest/25 ring-1 ring-brand-forest/10' : 'bg-gray-50')}>
            <div className="flex items-start justify-between">
              <div className="flex flex-col gap-1">
                <p className={cn('text-xs font-bold uppercase tracking-widest leading-tight', isWon ? 'text-brand-forest' : 'text-gray-400')}>{m.label}</p>
                {isWon && <span className="text-[9px] font-bold uppercase tracking-widest text-brand-forest bg-brand-forest/10 px-1.5 py-0.5 rounded-full w-fit">North Star</span>}
              </div>
              {m.delta ? (
                <div className={cn(
                  'flex items-center text-xs font-bold px-2 py-0.5 rounded-full shrink-0',
                  m.delta.isImprovement ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                )}>
                  {m.delta.isImprovement
                    ? <ArrowDownRight className="w-3 h-3 mr-0.5" />
                    : <ArrowUpRight   className="w-3 h-3 mr-0.5" />}
                  {m.delta.label}
                </div>
              ) : (
                <span className="text-xs text-gray-300 font-semibold">—</span>
              )}
            </div>
            <p className="text-2xl font-bold text-brand-dark tabular-nums">
              {m.cost !== null ? fmt$(m.cost) : '—'}
            </p>
            <div className="flex items-center justify-between pt-1 border-t border-gray-200">
              <div className="flex items-center gap-1.5">
                <span className="text-xl font-bold text-brand-forest tabular-nums">{fmtN(m.count)}</span>
                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{m.countLabel}</span>
              </div>
              {(() => { const cd = countDelta(m.count, m.prevCount); return cd && (
                <div className={cn('flex items-center text-xs font-bold px-2 py-0.5 rounded-full', cd.isUp ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600')}>
                  {cd.isUp ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
                  {cd.label}
                </div>
              ); })()}
            </div>
            {m.goal !== undefined && m.cost !== null && (
              <div className="flex items-center justify-between pt-1 border-t border-gray-200">
                <span className="text-xs text-gray-600">Goal: {fmt$(m.goal)}</span>
                <span className={cn(
                  'text-xs font-bold px-1.5 py-0.5 rounded-full',
                  m.cost <= m.goal ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                )}>
                  {m.cost <= m.goal ? '✓ On Track' : '✗ Off Track'}
                </span>
              </div>
            )}
          </div>
          );
        })}
      </div>

      {d.focus === 'SMB' && (() => {
        const mobileAppRows = d.extensions.filter(e => e.extensionType === 'MOBILE_APP');
        if (mobileAppRows.length === 0) return null;
        const spend = mobileAppRows.reduce((s, e) => s + e.spend, 0);
        const downloads = mobileAppRows.reduce((s, e) => s + e.leads, 0);
        const costPerDownload = downloads > 0 ? spend / downloads : null;
        const mobileCards = [
          { label: 'Cost / Download', value: costPerDownload !== null ? `$${costPerDownload.toFixed(2)}` : '—' },
          { label: 'Downloads',       value: fmtN(downloads) },
          { label: 'Extension Spend', value: fmt$(spend) },
        ];
        const callCards = [
          { label: 'Calls', value: d.totalCalls, prevValue: d.prevTotalCalls },
          { label: 'Calls MQL', value: d.callMqls, prevValue: d.prevCallMqls },
          { label: 'Calls SQL', value: d.callSqls, prevValue: d.prevCallSqls },
          { label: 'Calls Won', value: d.callWon, prevValue: d.prevCallWon },
        ];
        return (
          <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Mobile App Download */}
            <div className="rounded-2xl border border-blue-100 bg-blue-50/40 overflow-hidden">
              <div className="flex items-center gap-2 px-5 pt-4 pb-3">
                <div className="p-1.5 bg-blue-100 rounded-lg">
                  <Smartphone className="w-3.5 h-3.5 text-blue-700" />
                </div>
                <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Mobile App Download</p>
              </div>
              <div className="grid grid-cols-3 gap-3 px-4 pb-4">
                {mobileCards.map(c => (
                  <div key={c.label} className="bg-white/70 rounded-xl p-4">
                    <p className="text-2xl font-bold text-brand-dark tabular-nums">{c.value}</p>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mt-1">{c.label}</p>
                  </div>
                ))}
              </div>
              <div className="flex items-start gap-1.5 px-5 py-3 border-t border-blue-100 bg-blue-50/60">
                <Info className="w-3 h-3 text-blue-400 mt-0.5 shrink-0" />
                <p className="text-[11px] text-gray-500 font-medium leading-snug">Spend reflects only the Mobile App extension&apos;s own cost, not full campaign spend.</p>
              </div>
            </div>

            {/* Call Conversions */}
            <div className="rounded-2xl border border-purple-100 bg-purple-50/30 overflow-hidden">
              <div className="flex items-center gap-2 px-5 pt-4 pb-3">
                <div className="p-1.5 bg-purple-100 rounded-lg">
                  <Phone className="w-3.5 h-3.5 text-purple-700" />
                </div>
                <p className="text-xs font-bold uppercase tracking-widest text-purple-700">Call Conversions</p>
              </div>
              <div className="grid grid-cols-4 gap-3 px-4 pb-4">
                {callCards.map(c => (
                  <div key={c.label} className="bg-white/70 rounded-xl p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-2xl font-bold text-brand-dark tabular-nums">{fmtN(c.value)}</p>
                      {(() => {
                        const delta = countDelta(c.value, c.prevValue);
                        return delta ? (
                          <div className={cn('flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0', delta.isUp ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600')}>
                            {delta.isUp ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
                            {delta.label}
                          </div>
                        ) : null;
                      })()}
                    </div>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mt-1">{c.label}</p>
                    <p className="text-[10px] font-medium text-gray-400 mt-1 tabular-nums">Compare: {fmtN(c.prevValue)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─── Funnel ───────────────────────────────────────────────────────────────────

function FunnelPanel({ d }: { d: FocusStats }) {
  const mqlRate = d.platformConversions > 0 ? (d.totalMqls / d.platformConversions) * 100 : 0;
  const sqlRate = d.totalMqls > 0 ? (d.totalSqls / d.totalMqls) * 100 : 0;
  const wonRate = d.totalSqls > 0 ? (d.totalWon / d.totalSqls) * 100 : 0;

  // Funnel narrows: each bar is proportional to volume relative to top-of-funnel
  const topVal = d.platformConversions || 1;
  const stages = [
    {
      label: 'Leads',
      value: d.platformConversions,
      widthPct: 100,
      color: 'bg-purple-50 border-purple-200 text-purple-700',
      sub: null as null | { icon: typeof Phone; label: string; value: number; color: string }[],
    },
    {
      label: 'MQLs',
      value: d.totalMqls,
      widthPct: Math.min((d.totalMqls / topVal) * 100, 100),
      color: 'bg-brand-forest/10 border-brand-forest/20 text-brand-forest',
      sub: [
        { icon: Phone, label: 'Call', value: d.callMqls, color: 'text-blue-500' },
        { icon: FileText, label: 'Form', value: d.enrollmentMqls, color: 'text-purple-500' },
      ],
    },
    {
      label: 'SQLs',
      value: d.totalSqls,
      widthPct: Math.min((d.totalSqls / topVal) * 100, 100),
      color: 'bg-blue-50 border-blue-200 text-blue-600',
      sub: [
        { icon: Phone, label: 'Call', value: d.callSqls, color: 'text-blue-500' },
        { icon: FileText, label: 'Form', value: d.enrollmentSqls, color: 'text-purple-500' },
      ],
    },
    {
      label: 'Closed Won',
      value: d.totalWon,
      widthPct: Math.min((d.totalWon / topVal) * 100, 100),
      color: 'bg-brand-forest/15 border-brand-forest/40 text-brand-forest',
      isNorthStar: true,
      sub: [
        { icon: Phone, label: 'Call', value: d.callWon, color: 'text-blue-500' },
        { icon: FileText, label: 'Form', value: d.enrollmentWon, color: 'text-purple-500' },
      ],
    },
  ];

  // Connectors between each pair of stages
  const connectors = [
    {
      rate: d.platformConversions > 0 ? `${mqlRate.toFixed(1)}%` : '—',
      label: 'Lead → MQL',
      avgDays: null as number | null,
    },
    {
      rate: d.totalMqls > 0 ? `${sqlRate.toFixed(1)}%` : '—',
      label: 'MQL → SQL',
      avgDays: d.avgDaysMqlToSql > 0 ? d.avgDaysMqlToSql : null,
    },
    {
      rate: d.totalSqls > 0 ? `${wonRate.toFixed(1)}%` : '—',
      label: 'SQL → Close',
      avgDays: d.avgDaysSqlToWon > 0 ? d.avgDaysSqlToWon : null,
    },
  ];

  return (
    <div className="bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-sm">
      <h3 className="text-xl font-bold text-brand-dark mb-1">{d.focus === 'ABM' ? 'Mixed-Scope Stage Distribution' : 'Funnel Distribution'}</h3>
      <p className="text-sm text-gray-500 font-medium mb-6">{d.focus === 'ABM'
        ? 'Mixed populations, not a conversion funnel. Leads: all-fleet platform conversions for the selected period and channel. MQL / SQL / Won: Fleets 101–500 and 500+; selected-period ABM form cohort; lifetime stage membership; all channels (independent of channel filter). Ratios compare displayed counts, not lead-to-customer conversion. Timing: last 12 months, all channels and segments; not this form cohort.'
        : 'Stage-event ratios, not an acquisition cohort. Timing: last 12 months, all channels and segments.'}</p>
      <div className="space-y-0">
        {stages.map((stage, i) => (
          <div key={stage.label}>
            {/* Stage bar */}
            <div className={cn(stage.isNorthStar && 'rounded-2xl bg-brand-forest/5 p-3 -mx-3 border border-brand-forest/15')}>
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2">
                  <span className={cn('text-sm font-bold', stage.isNorthStar ? 'text-brand-forest' : 'text-gray-700')}>{stage.label}</span>
                  {stage.isNorthStar && <span className="text-[10px] font-bold uppercase tracking-widest text-brand-forest bg-brand-forest/10 px-2 py-0.5 rounded-full">North Star</span>}
                </div>
                <span className="text-base font-bold text-brand-dark tabular-nums">{fmtN(stage.value)}</span>
              </div>
              <div className="h-9 w-full bg-gray-50 rounded-xl overflow-hidden border border-gray-100">
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: `${stage.widthPct}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, delay: i * 0.1, ease: 'easeOut' }}
                  className={cn('h-full border-r-2 rounded-xl', stage.color)}
                />
              </div>
              {stage.sub && (
                <div className="flex gap-4 mt-1.5 pl-1">
                  {stage.sub.map(({ icon: Icon, label, value, color }) => (
                    <div key={label} className="flex items-center gap-1.5">
                      <Icon className={cn('w-3 h-3', color)} />
                      <span className="text-xs text-gray-400">{label}: <strong className="text-gray-600">{fmtN(value)}</strong></span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Connector (between stages) */}
            {i < stages.length - 1 && (() => {
              const conn = connectors[i];
              return (
                <div className="flex items-center gap-2 py-2 pl-2">
                  <div className="flex flex-col items-center shrink-0">
                    <ChevronDown className="w-3.5 h-3.5 text-gray-300" />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                      {conn.rate} {d.focus === 'ABM' ? (i === 0 ? 'ratio (mixed scopes)' : 'ratio (lifetime membership)') : 'converted'}
                    </span>
                    {conn.avgDays !== null && (
                      <span className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-600 border border-blue-100">
                        <Clock className="w-3 h-3" />
                        avg {conn.avgDays.toFixed(1)}d to {conn.label.split('→ ')[1]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        ))}
      </div>
    </div>
  );
}


// ─── Main Component ───────────────────────────────────────────────────────────

export default function FocusDashboardClient({
  data: d,
  isAdmin = false,
  updateBudget,
}: {
  data: FocusStats;
  isAdmin?: boolean;
  updateBudget?: (focus: string, budget: number) => Promise<{ error?: string }>;
}) {
  const { start, end } = d.filterParams;
  const totalCtr = d.totalImpressions > 0 ? (d.totalClicks / d.totalImpressions) * 100 : 0;
  const prevCtr  = d.prevImpressions  > 0 ? (d.prevClicks  / d.prevImpressions)  * 100 : 0;
  const cpc      = d.totalClicks > 0 ? d.totalSpend / d.totalClicks : 0;
  const prevCpc  = d.prevClicks  > 0 ? d.prevSpend  / d.prevClicks  : 0;

  const kpis = [
    {
      name: 'Impressions',
      value: d.totalImpressions >= 1_000_000 ? `${(d.totalImpressions / 1_000_000).toFixed(1)}M` : `${(d.totalImpressions / 1000).toFixed(0)}k`,
      change: pct(d.totalImpressions, d.prevImpressions), isUp: up(d.totalImpressions, d.prevImpressions), icon: Eye, color: 'text-purple-600',
    },
    { name: 'Clicks',  value: fmtN(d.totalClicks), change: pct(d.totalClicks, d.prevClicks), isUp: up(d.totalClicks, d.prevClicks), icon: MousePointer2, color: 'text-blue-600' },
    { name: 'CTR',     value: `${totalCtr.toFixed(2)}%`, change: pct(totalCtr, prevCtr),     isUp: up(totalCtr, prevCtr),           icon: Target,        color: 'text-emerald-600' },
    { name: 'Spend',   value: fmt$(d.totalSpend),   change: pct(d.totalSpend, d.prevSpend),  isUp: up(d.totalSpend, d.prevSpend),   icon: DollarSign,    color: 'text-brand-forest' },
    { name: 'CPC',     value: cpc > 0 ? `$${cpc.toFixed(2)}` : '—', change: pct(cpc, prevCpc), isUp: up(prevCpc, cpc), icon: TrendingDown, color: 'text-cyan-600' },
    { name: d.focus === 'ABM' ? 'Platform Conv. Actions' : 'Leads', value: fmtN(d.platformConversions), change: pct(d.platformConversions, d.prevConversions), isUp: up(d.platformConversions, d.prevConversions), icon: BarChart2, color: 'text-brand-orange' },
    {
      name: d.focus === 'ABM' ? 'Cost / Conv. Action' : 'Cost Per Lead',
      value: d.platformConversions > 0 ? `$${Math.round(d.totalSpend / d.platformConversions).toLocaleString()}` : '—',
      change: d.platformConversions > 0 && d.prevConversions > 0 && d.prevSpend > 0
        ? pct(d.totalSpend / d.platformConversions, d.prevSpend / d.prevConversions)
        : '—',
      isUp: d.platformConversions > 0 && d.prevConversions > 0
        ? up(d.prevSpend / d.prevConversions, d.totalSpend / d.platformConversions)
        : true,
      icon: TrendingDown,
      color: 'text-brand-forest',
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-20">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-brand-dark tracking-tight">{FOCUS_LABELS[d.focus] ?? d.focus}</h1>
          <p className="text-gray-500 mt-1">{fmtDateRange(start, end)} · Filtered by focus segment</p>
        </div>
      </div>

      {/* Filter Bar */}
      <FilterBar
        channelOptions={[
          { value: 'all', label: 'All Channels' },
          { value: 'Google', label: 'Google Ads' },
          { value: 'Meta', label: 'Meta Ads' },
          { value: 'StackAdapt', label: 'StackAdapt' },
        ]}
      />

      {/* Budget Pacing */}
      <BudgetPacing d={d} isAdmin={isAdmin} updateBudget={updateBudget} />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
        {kpis.map((k, i) => <KpiCard key={k.name} {...k} delay={i * 0.05} />)}
      </div>

      {/* Cost Efficiency */}
      <CostEfficiency d={d} />

      {/* Trend Chart + Funnel */}
      <div className="grid lg:grid-cols-3 gap-8">
        <TrendChart dailyData={d.dailyData} dateRange={fmtDateRange(start, end)} defaultMetric="mql" prepassFocus={d.focus} />
        <FunnelPanel d={d} />
      </div>

      {/* Fleet Size Breakdown (PrePass ABM) */}
      {d.fleetDistribution && d.fleetDistribution.length > 0 && (
        <FleetSizeTable data={d.fleetDistribution} />
      )}

      {/* Channel Breakdown Table */}
      <ChannelTable initialChannels={d.channels} fleetBands={d.fleetBands}
        subtitle={d.focus === 'ABM' ? 'Attributed paid-channel period stages; all fleet sizes; excludes Unattributed. Different scope from the qualified form-cohort headline. Badges show change vs. comparison period.' : undefined} />

      {/* Product Performance Table */}
      <ChannelTable
        initialChannels={d.products}
        firstColumnLabel="Product"
        title="Product Performance"
        subtitle="Metrics by product line · Badges show change vs. comparison period"
        fleetBands={d.fleetBands}
        showColumnSelector
      />

      {/* Campaign performance (all three PrePass focuses) */}
      <ChannelTable
        initialChannels={d.campaignPerformance}
        firstColumnLabel="Campaign"
        title="Campaign Performance"
        subtitle={d.focus === 'ABM'
          ? 'Campaign × channel · CRM Form Leads are unique Marketo contacts attributed by paid campaign UTM; MQL/SQL/WON preserve lifetime progression. Meta Website Contacts and Meta Lead Actions are provider-attributed events, may overlap, and are not unique people. Unmatched CRM contacts remain available as Unattributed. Costs use campaign spend / CRM stage count.'
          : 'Campaign × channel · Technical and unattributed rows are excluded · Badges compare the selected periods.'}
        showQualifiedCampaignMetrics={d.focus === 'ABM'}
        showMetaCampaignActionMetrics={d.focus === 'ABM'}
        leadColumnLabel={d.focus === 'ABM' ? 'CRM Form Leads' : undefined}
        costPerLeadColumnLabel={d.focus === 'ABM' ? 'Cost / CRM Form Lead' : undefined}
        showColumnSelector
        showCampaignFilters
        defaultVisibleColumnIds={d.focus === 'ABM'
          ? ['spend', 'leads', 'cpl', 'metaContactActions', 'metaLeadActions', 'metaConversionActions', 'mqls', 'cpmql']
          : ['spend', 'leads', 'cpl', 'mqls', 'cpmql']}
        hideZeroRows
      />

      {/* Preserve the existing ABM audience cohort comparison */}
      {d.focus === 'ABM' && (
        <ChannelTable
          initialChannels={d.campaignTypes}
          firstColumnLabel="Campaign Type"
          title="ABM Campaign Type Performance"
          subtitle="Say Primer vs. PMax vs. traditional targeting vs. StackAdapt retargeting · PMax is reported separately—even when its name includes Say Primer—because audience signals guide delivery but do not restrict it exclusively to that audience · StackAdapt = Meta/Google campaigns using StackAdapt audiences for retargeting; direct StackAdapt branding campaigns are excluded · Badges show change vs. comparison period"
        />
      )}

      {/* Meta Creatives */}
      <MetaAdPreviews creatives={d.metaCreatives} advertiserName="PrePass" logoUrl="/prepass-social-logo.jpg" showFunnel />

      {/* Google Search Creatives */}
      <GoogleAdPreviews creatives={d.googleCreatives} advertiserName="PrePass" />

    </div>
  );
}
