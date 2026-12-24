/** Already-mapped weekly narrative fields; unrelated metadata is preserved. */
export type AuritReportingReadout = {
  overallStory: string;
  wins: readonly string[];
  opportunities: readonly string[];
  accomplishments: readonly string[];
  focusNextWeek: readonly string[];
  executionContext: readonly string[];
};

function containsExcludedMetric(text: string): boolean {
  // Normalize only for detection. Returned safe prose stays byte-for-byte intact.
  // Punctuation also covers snake_case / qualified event identifiers; Unicode
  // spacing, dashes and zero-width separators must not bypass the exclusion.
  const normalized = text.normalize('NFKC')
    .replace(/(?:->|=>|[→⇒⟶⟹➜➝➞➡⇢⇾])/gu, ' to ')
    .replace(/[\p{P}\p{Z}\s\u2212\u200B-\u200D\u2060\uFEFF]+/gu, ' ');
  return /\bforms?\s*start(?:ed|s)?\b|\bstarts?\s*to\s*fills?\b|\bcompletion\s*(?:rates?|ratios?|percentages?)\b/i.test(normalized);
}

function sanitizeStory(story: string): string {
  if (!containsExcludedMetric(story)) return story;
  if (/\bforms?[.!?]\s+starts?\b/i.test(story)) return '';
  // Segmentation is deliberately conservative: sentence fragments, numeric
  // continuations, abbreviations and missing runtime support fail closed. Never
  // split clauses or delete only a label while leaving its metric behind.
  if (typeof Intl.Segmenter !== 'function') return '';
  try {
    const segments = Array.from(
      new Intl.Segmenter('en', { granularity: 'sentence' }).segment(story),
      part => part.segment,
    );
    if (segments.length < 2 || segments.join('') !== story) return '';
    for (let index = 1; index < segments.length; index++) {
      const previous = segments[index - 1];
      if (!/[.!?]["'”’)}\]]*\s+$/u.test(previous)
        || /\b(?:vs|etc|mr|mrs|ms|dr|prof|no|st|e\.g|i\.e)\.\s*$/iu.test(previous)
        || !/^\s*["'“‘({\[]*\p{Lu}/u.test(segments[index])) return '';
    }
    const safe = segments.filter(segment => !containsExcludedMetric(segment) && !/\bstarts\b/i.test(segment)).join('').trim();
    // A reference can cross a sentence boundary (e.g. a punctuated event name).
    return containsExcludedMetric(safe) ? '' : safe;
  } catch {
    return '';
  }
}

/**
 * Aurit-only publication filter for legacy cached prose. This never modifies the
 * stored record, recalculates metrics, or invents replacement narrative. Apply
 * before serializing the readout to either dashboard, not only while rendering.
 * An empty readout is intentionally retained when all prose has been removed.
 */
export function sanitizeAuritReadout<T extends AuritReportingReadout>(readout: T | null): T | null {
  if (readout === null) return null;
  const safeBullets = (items: readonly string[]) => items.filter(item => !containsExcludedMetric(item));
  return {
    ...readout,
    overallStory: sanitizeStory(readout.overallStory),
    wins: safeBullets(readout.wins),
    opportunities: safeBullets(readout.opportunities),
    accomplishments: safeBullets(readout.accomplishments),
    focusNextWeek: safeBullets(readout.focusNextWeek),
    executionContext: safeBullets(readout.executionContext),
  };
}
