export type State48WeeklyReadout = {
  generatedAt: string;
  weekOf: string;
  periodStart: string;
  periodEnd: string;
  overallStory: string;
  wins: string[];
  opportunities: string[];
  accomplishments: string[];
  focusNextWeek: string[];
  executionContext: string[];
  isStale: boolean;
};

function stringItems(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
}

/** Only approved or published, valid dated snapshots can reach the dashboard. */
export function mapState48WeeklyReadout(value: unknown, now = new Date()): State48WeeklyReadout | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (row.status !== 'approved' && row.status !== 'published') return null;
  const dateFields = ['generated_at', 'week_of', 'period_start', 'period_end'] as const;
  for (const key of dateFields) {
    if (typeof row[key] !== 'string' || !Number.isFinite(Date.parse(row[key] as string))) return null;
  }
  const generatedAt = row.generated_at as string;
  const periodEnd = row.period_end as string;
  const dayMs = 86_400_000;
  return {
    generatedAt,
    weekOf: row.week_of as string,
    periodStart: row.period_start as string,
    periodEnd,
    overallStory: typeof row.overall_story === 'string' ? row.overall_story : '',
    wins: stringItems(row.wins),
    opportunities: stringItems(row.opportunities),
    accomplishments: stringItems(row.accomplishments),
    focusNextWeek: stringItems(row.focus_next_week),
    executionContext: stringItems(row.execution_context),
    isStale: now.getTime() - Date.parse(generatedAt) > 8 * dayMs
      || now.getTime() - Date.parse(periodEnd) > 14 * dayMs,
  };
}
