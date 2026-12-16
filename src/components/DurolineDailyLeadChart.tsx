'use client';

import React from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const dateLabel = (value: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));

export default function DurolineDailyLeadChart({ days }: { days: Array<{ date: string; leads: number }> }) {
  return <div data-daily-points={days.length} data-daily-total={days.reduce((sum, day) => sum + day.leads, 0)} role="img" aria-label="Daily lead volume for the last 90 days, including days with no leads" className="h-[300px] min-w-0 w-full sm:h-[340px]">
    <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 960, height: 300 }}>
      <LineChart data={days} margin={{ top: 15, right: 38, bottom: 12, left: -20 }} accessibilityLayer>
        <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tickFormatter={dateLabel} minTickGap={44} interval="preserveStartEnd" tick={{ fill: '#64748b', fontSize: 12 }} tickLine={false} axisLine={false} dy={10} />
        <YAxis allowDecimals={false} domain={[0, 'auto']} tick={{ fill: '#64748b', fontSize: 12 }} tickLine={false} axisLine={false} width={48} />
        <Tooltip labelFormatter={value => dateLabel(String(value))} formatter={value => [Number(value), 'Leads']} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 }} />
        <Line type="linear" dataKey="leads" name="Leads" stroke="#1f5b43" strokeWidth={2.5} dot={false} activeDot={{ r: 4, fill: '#f47b40', stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>;
}
