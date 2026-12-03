export type State48BudgetDirection = {
  status: 'going_up' | 'holding' | 'going_down';
  explanation: string;
  instructedAt: string | null;
};

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    || !Number.isFinite(Date.parse(value))) return false;
  // Date.parse rolls impossible calendar dates (e.g. February 30) forward.
  const date = value.slice(0, 10);
  return new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date
    && Number(value.slice(11, 13)) < 24;
}

function mapBudgetDirection(raw: unknown): State48BudgetDirection | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = (raw as Record<string, unknown>).budget_direction;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const direction = value as Record<string, unknown>;
  if (direction.status !== 'going_up' && direction.status !== 'holding' && direction.status !== 'going_down') return null;
  if (typeof direction.explanation !== 'string' || !direction.explanation.trim()) return null;
  if (direction.instructed_at !== null && !isIsoTimestamp(direction.instructed_at)) return null;
  // Explicit public allowlist: raw output and instruction source IDs stay server-side.
  return {
    status: direction.status,
    explanation: direction.explanation.trim(),
    instructedAt: typeof direction.instructed_at === 'string' ? direction.instructed_at : null,
  };
}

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
  budgetDirection?: State48BudgetDirection | null;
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
    budgetDirection: mapBudgetDirection(row.raw_agent_output),
    isStale: now.getTime() - Date.parse(generatedAt) > 8 * dayMs
      || now.getTime() - Date.parse(periodEnd) > 14 * dayMs,
  };
}
