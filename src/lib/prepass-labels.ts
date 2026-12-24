/**
 * PrePass shows the internal "FD360" segment as "Compliance" (Dustin, Dec 2026).
 * Campaign and ad names keep FD360 so they match the ad platforms, and budgets, database functions and
 * filters still use it. Never use these helpers on a campaign name or on a value that goes into a query.
 */
const FD360 = /(?<![A-Za-z0-9])F[DT][ -]?360/gi;
const REPEATED = /(?<![A-Za-z0-9])Compliance(?:[\s_|:+&/–—-]+(?:and\s+)?Compliance)+(?![A-Za-z0-9])/gi;
const REPEATED_AND = /\bCompliance\s+and\s+Compliance\b/gi;

/** Text as people should read it: "FD360 + Compliance" and "FD360" both become "Compliance". */
export function prepassText(text: string): string {
  if (text.search(FD360) === -1) return text;
  return text.replace(FD360, 'Compliance').replace(REPEATED_AND, 'Compliance').replace(REPEATED, 'Compliance');
}

// Real ad copy is shown exactly as it ran. IDs, join keys and links must keep their original value.
const KEEP_AS_IS = /^(headlines?|descriptions?|primaryText|focus|segment|group|campaign_segment)$|(id|identity|key|url|link|href)$/i;

/**
 * Copy of a written summary (weekly, monthly, sales or creative insights) with FD360 relabelled in its text.
 * A bare "FD360" is left alone because it is a segment code that the screens compare against.
 */
export function prepassDisplayData<T>(value: T): T {
  if (typeof value === 'string') {
    const isCode = value === 'FD360';
    const isLink = /^(https?:|\/)/i.test(value);
    return (isCode || isLink ? value : prepassText(value)) as T;
  }
  if (Array.isArray(value)) return value.map((item) => prepassDisplayData(item)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, KEEP_AS_IS.test(k) ? v : prepassDisplayData(v)]),
    ) as T;
  }
  return value;
}
