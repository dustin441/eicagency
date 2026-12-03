'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, ClipboardList } from 'lucide-react';
import type { State48WeeklyReadout } from '@/lib/state48-weekly-readout';

function ReadoutColumn({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  if (!items.length) return null;
  return (
    <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
      <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900">{icon}{title}</h3>
      <ul className="mt-3 space-y-2">
        {items.map((item, index) => <li key={index} className="text-sm leading-6 text-gray-600">{item}</li>)}
      </ul>
    </div>
  );
}

export default function State48WeeklyInsights({ readout }: { readout: State48WeeklyReadout | null }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section aria-labelledby="state48-weekly-insights" className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 id="state48-weekly-insights" className="text-xs font-semibold uppercase tracking-widest text-gray-400">Weekly AI Insights</h2>
          <p className="mt-2 text-xl font-bold text-gray-900">State Forty Eight</p>
          {readout && <>
            <p className="mt-1 text-xs font-medium text-gray-500">Reporting period: {readout.periodStart} - {readout.periodEnd}</p>
            <p className="mt-1 text-xs text-gray-400">Generated {new Date(readout.generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} (UTC)</p>
          </>}
          <p className="mt-2 text-xs leading-5 text-gray-500">Fixed weekly summary. Dashboard filters do not change or regenerate these insights.</p>
          {readout?.isStale && <p className="mt-2 text-xs font-semibold text-amber-700" role="status">Older weekly report. A newer approved summary is not yet available.</p>}
        </div>
        {readout && <button
          type="button" aria-expanded={expanded} aria-controls="state48-weekly-details"
          onClick={() => setExpanded(value => !value)}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50"
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {expanded ? 'Hide details' : 'Show details'}
        </button>}
      </div>
      {!readout ? <p className="mt-4 text-sm text-gray-400">No approved weekly insights are available yet. Check back after the next weekly report is published.</p> : <>
        {readout.overallStory && <p className="mt-5 max-w-5xl text-sm leading-7 text-gray-700">{readout.overallStory}</p>}
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <ReadoutColumn title="Wins" items={readout.wins} icon={<CheckCircle2 size={16} className="text-emerald-600" />} />
          <ReadoutColumn title="Opportunities" items={readout.opportunities} icon={<AlertTriangle size={16} className="text-amber-500" />} />
          <ReadoutColumn title="Next Week" items={readout.focusNextWeek} icon={<ClipboardList size={16} className="text-brand-orange" />} />
        </div>
        <div id="state48-weekly-details" hidden={!expanded} className="mt-4 grid gap-4 lg:grid-cols-2">
          {expanded && <>
            <ReadoutColumn title="Accomplishments" items={readout.accomplishments} icon={<CheckCircle2 size={16} className="text-brand-forest" />} />
            <ReadoutColumn title="Context" items={readout.executionContext} icon={<ClipboardList size={16} className="text-gray-500" />} />
          </>}
        </div>
      </>}
    </section>
  );
}
