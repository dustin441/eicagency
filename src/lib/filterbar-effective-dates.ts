export type EffectiveFilterDates = { start: string; end: string; comp_start: string; comp_end: string; channel: string };
/** Opt-in server defaults keep the shared controls aligned with the actual queried period. */
export function resolveEffectiveFilterDates(params: Pick<URLSearchParams, 'get'>, effective: EffectiveFilterDates | undefined, fallback: { start: string; end: string }): EffectiveFilterDates {
 return { start: params.get('start') ?? effective?.start ?? fallback.start, end: params.get('end') ?? effective?.end ?? fallback.end, comp_start: params.get('comp_start') ?? effective?.comp_start ?? '', comp_end: params.get('comp_end') ?? effective?.comp_end ?? '', channel: params.get('channel') ?? effective?.channel ?? 'all' };
}
