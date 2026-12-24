'use client';

import React, { Suspense, useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Calendar, ChevronDown, SlidersHorizontal, Check, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolveEffectiveFilterDates, type EffectiveFilterDates } from '@/lib/filterbar-effective-dates';
import { positionViewportPopover, type ViewportPopoverPosition } from '@/lib/popover-position';
import {
  computeCompDates,
  fmtDate,
  fmtDateShort,
  detectPreset,
  getPresetDates,
  PRESETS,
  type PresetKey
} from '@/lib/date-utils';


// ─── DateRangePicker ──────────────────────────────────────────────────────────

function DateRangePicker({
  start, end,
  onApply,
}: {
  start: string;
  end: string;
  onApply: (start: string, end: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activePreset, setActivePreset] = useState<PresetKey>(() => detectPreset(start, end));
  const [customStart, setCustomStart] = useState(start);
  const [customEnd, setCustomEnd]     = useState(end);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menuPosition, setMenuPosition] = useState<ViewportPopoverPosition | null>(null);

  const updateMenuPosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuPosition(positionViewportPopover({
      triggerLeft: rect.left,
      triggerBottom: rect.bottom,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    }));
  }, []);

  // Sync when URL changes externally (back/forward)
  useEffect(() => {
    // This local draft state intentionally mirrors navigation-controlled props.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActivePreset(detectPreset(start, end));
    setCustomStart(start);
    setCustomEnd(end);
  }, [start, end]);

  // Close on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, updateMenuPosition]);

  const handlePreset = (key: PresetKey) => {
    setActivePreset(key);
    if (key !== 'custom') {
      const dates = getPresetDates(key)!;
      onApply(dates.start, dates.end);
      setOpen(false);
    }
  };

  const handleCustomApply = () => {
    if (customStart && customEnd) {
      onApply(customStart, customEnd);
      setOpen(false);
    }
  };

  const buttonLabel = activePreset !== 'custom'
    ? PRESETS.find(p => p.key === activePreset)?.label ?? `${fmtDateShort(start)} – ${fmtDateShort(end)}`
    : `${fmtDateShort(start)} – ${fmtDateShort(end)}`;

  return (
    <div ref={ref} className="static sm:relative">
      <button
        ref={buttonRef}
        onClick={() => {
          if (!open) updateMenuPosition();
          setOpen(o => !o);
        }}
        className={cn(
          'flex items-center gap-2 border rounded-xl px-3 py-2 text-sm font-semibold text-gray-700 transition-all',
          open
            ? 'bg-brand-forest text-white border-brand-forest shadow-sm'
            : 'bg-gray-50 border-gray-200 hover:bg-gray-100 hover:border-gray-300'
        )}
      >
        <Calendar className={cn('w-3.5 h-3.5', open ? 'text-white' : 'text-gray-400')} />
        <span className={open ? 'text-white' : ''}>{buttonLabel}</span>
        <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open ? 'rotate-180 text-white' : 'text-gray-400')} />
      </button>

      {open && menuPosition && (
        <div
          className="fixed z-50 mt-0 flex flex-col overflow-x-hidden overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-2xl sm:flex-row"
          style={{
            left: menuPosition.left,
            top: menuPosition.top,
            width: menuPosition.width,
            maxHeight: menuPosition.maxHeight,
          }}
        >
          {/* Preset list */}
          <div className="w-full shrink-0 border-b border-gray-100 py-2 sm:w-44 sm:border-b-0 sm:border-r">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-3 pb-2 pt-1">Date Range</p>
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => handlePreset(p.key)}
                className={cn(
                  'w-full text-left px-3 py-2 text-sm font-medium transition-colors flex items-center justify-between gap-2',
                  activePreset === p.key
                    ? 'bg-brand-forest text-white'
                    : 'text-gray-700 hover:bg-gray-50'
                )}
              >
                <span>{p.label}</span>
                {activePreset === p.key && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            ))}
          </div>

          {/* Custom date inputs — shown when Custom range is active */}
          <div className={cn(
            'flex flex-col gap-4 p-4 transition-all',
            activePreset === 'custom' ? 'w-full opacity-100 sm:w-56' : 'w-0 p-0 overflow-hidden opacity-0 pointer-events-none'
          )}>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">Custom Range</p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-gray-500 mb-1.5 block">From</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={e => setCustomStart(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-forest/20 focus:border-brand-forest/30"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 mb-1.5 block">To</label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={e => setCustomEnd(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-forest/20 focus:border-brand-forest/30"
                />
              </div>
            </div>
            <button
              onClick={handleCustomApply}
              disabled={!customStart || !customEnd}
              className="w-full bg-brand-forest text-white py-2.5 rounded-xl text-sm font-bold hover:bg-brand-forest/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              Apply Range
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Generic Select ───────────────────────────────────────────────────────────

function Select({
  label, value, options, onChange, className,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{label}</label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="appearance-none bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 pr-8 text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-forest/20 cursor-pointer min-w-[120px]"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
      </div>
    </div>
  );
}

// ─── Source / Medium Dropdown ─────────────────────────────────────────────────

function SourceMediumSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { value: string; label: string; channel?: string }[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    if (open) document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [open]);

  // Focus search input when opened
  useEffect(() => {
    if (open && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [open]);

  const filtered = useMemo(() => {
    if (!search.trim()) return options;
    const q = search.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  const selectedLabel = options.find((o) => o.value === value)?.label ?? 'All Source / Medium';

  return (
    <div ref={ref} className="flex flex-col gap-1">
      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Source / Medium</label>
      <div className="relative">
        <button
          onClick={() => setOpen((o) => !o)}
          className={cn(
            'flex items-center gap-2 border rounded-xl px-3 py-2 text-sm font-semibold transition-all max-w-[220px]',
            open
              ? 'bg-brand-forest text-white border-brand-forest shadow-sm'
              : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100 hover:border-gray-300'
          )}
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronDown className={cn('w-3.5 h-3.5 shrink-0 transition-transform', open ? 'rotate-180 text-white' : 'text-gray-400')} />
        </button>

        {open && (
          <div className="absolute top-full left-0 mt-2 z-50 bg-white rounded-2xl border border-gray-100 shadow-2xl overflow-hidden w-[280px]">
            {/* Search input */}
            <div className="p-2 border-b border-gray-100">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search sources…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-8 pr-3 py-2 text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-forest/20 focus:border-brand-forest/30"
                />
              </div>
            </div>

            {/* Options list */}
            <div className="max-h-[280px] overflow-y-auto py-1">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-sm text-gray-400 text-center">No matches found</div>
              ) : (
                filtered.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                      setSearch('');
                    }}
                    className={cn(
                      'w-full text-left px-3 py-2 text-sm font-medium transition-colors flex items-center justify-between gap-2',
                      value === option.value
                        ? 'bg-brand-forest text-white'
                        : 'text-gray-700 hover:bg-gray-50'
                    )}
                  >
                    <span className="truncate">{option.label}</span>
                    {value === option.value && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── DateInput (used for compare custom range) ────────────────────────────────

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{label}</label>
      <div className="relative">
        <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-3 py-2 text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-forest/20 min-w-[148px]"
        />
      </div>
    </div>
  );
}

// ─── Main FilterBar ───────────────────────────────────────────────────────────

type CompareMode = 'prev_period' | 'prev_year' | 'custom';

export interface FilterBarProps {
  /** Opt-in effective server window; existing consumers retain their rolling defaults. */
  effectiveFilters?: EffectiveFilterDates;
  showFocus?: boolean;
  showChannel?: boolean;
  showCompare?: boolean;
  /** Overrides the default All/Google/Meta channel options. */
  channelOptions?: { value: string; label: string }[];
  sourceMediumOptions?: { value: string; label: string; channel: string }[];
  selectedSourceMedium?: string;
  productOptions?: { value: string; label: string }[];
  /** Page-specific filter controls rendered right after the channel filter. */
  extraFilters?: React.ReactNode;
}

function FilterBarSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 h-[72px] animate-pulse" />
  );
}

function FilterBarInner({
  showFocus = false,
  showChannel = true,
  showCompare = true,
  channelOptions,
  effectiveFilters,
  sourceMediumOptions = [],
  selectedSourceMedium = 'all',
  productOptions = [],
  extraFilters,
}: FilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const effective = resolveEffectiveFilterDates(searchParams, effectiveFilters, getPresetDates('last30')!);
  const [start, setStart] = useState(effective.start);
  const [end, setEnd] = useState(effective.end);
  const [compareMode, setCompareMode] = useState<CompareMode>(
    (searchParams.get('compare') as CompareMode | null) ?? 'prev_period'
  );
  const [customCompStart, setCustomCompStart] = useState(effective.comp_start);
  const [customCompEnd,   setCustomCompEnd]   = useState(effective.comp_end);
  const [channel, setChannel] = useState(effective.channel);
  const [focus,   setFocus]   = useState(searchParams.get('focus')   ?? 'all');
  const [product, setProduct] = useState(searchParams.get('product') ?? 'all');

  useEffect(() => {
    const defaults = resolveEffectiveFilterDates(searchParams, effectiveFilters, getPresetDates('last30')!);
    // Draft controls must mirror URL navigation and the server-resolved account-local window.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStart(defaults.start);
    setEnd(defaults.end);
    setCompareMode((searchParams.get('compare') as CompareMode | null) ?? 'prev_period');
    setCustomCompStart(defaults.comp_start);
    setCustomCompEnd(defaults.comp_end);
    setChannel(defaults.channel);
    setFocus(searchParams.get('focus')     ?? 'all');
    setProduct(searchParams.get('product') ?? 'all');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString(), effectiveFilters?.start, effectiveFilters?.end, effectiveFilters?.comp_start, effectiveFilters?.comp_end, effectiveFilters?.channel]);

  const buildParams = useCallback(
    (overrides: Partial<{
      start: string; end: string; compareMode: CompareMode;
      customCompStart: string; customCompEnd: string;
      channel: string; focus: string; product: string;
    }> = {}) => {
      const s   = overrides.start           ?? start;
      const e   = overrides.end             ?? end;
      const cm  = overrides.compareMode     ?? compareMode;
      const ccs = overrides.customCompStart ?? customCompStart;
      const cce = overrides.customCompEnd   ?? customCompEnd;
      const ch  = overrides.channel         ?? channel;
      const fo  = overrides.focus           ?? focus;
      const pr  = overrides.product         ?? product;

      const preserveEffective = effectiveFilters && overrides.start === undefined && overrides.end === undefined && overrides.compareMode === undefined;
      const comp = cm === 'custom' || preserveEffective
        ? { compStart: ccs, compEnd: cce }
        : computeCompDates(s, e, cm);

      const params = new URLSearchParams(searchParams.toString());
      params.set('start', s);
      params.set('end', e);
      params.set('comp_start', comp.compStart);
      params.set('comp_end', comp.compEnd);
      params.set('channel', ch);
      params.set('focus', fo);
      if (productOptions.length > 0) params.set('product', pr);
      params.set('compare', cm);
      return params;
    },
    [start, end, compareMode, customCompStart, customCompEnd, channel, focus, product, productOptions.length, searchParams, effectiveFilters]
  );

  const apply = useCallback((overrides = {}) => {
    router.push(`${pathname}?${buildParams(overrides).toString()}`);
  }, [buildParams, pathname, router]);

  const handleDateRange = (newStart: string, newEnd: string) => {
    setStart(newStart);
    setEnd(newEnd);
    apply({ start: newStart, end: newEnd });
  };

  const handleChannel = (v: string) => { setChannel(v); apply({ channel: v }); };
  const handleFocus   = (v: string) => { setFocus(v);   apply({ focus: v }); };
  const handleProduct = (v: string) => { setProduct(v); apply({ product: v }); };
  const handleSourceMedium = (v: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (v === 'all') params.delete('source_medium');
    else params.set('source_medium', v);
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleCompareMode = (v: CompareMode) => {
    setCompareMode(v);
    if (v !== 'custom') apply({ compareMode: v });
  };

  const resolvedComp = compareMode === 'custom' || effectiveFilters
    ? { compStart: customCompStart, compEnd: customCompEnd }
    : computeCompDates(start, end, compareMode);

  return (
    <div className="relative bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <div className="flex flex-wrap items-end gap-3">
        {/* Label */}
        <div className="flex items-center gap-2 self-end pb-2 mr-1">
          <SlidersHorizontal className="w-4 h-4 text-gray-400" />
          <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Filters</span>
        </div>

        {/* Date range picker */}
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Date Range</label>
          <DateRangePicker start={start} end={end} onApply={handleDateRange} />
        </div>

        {showCompare && <>
          <div className="self-end pb-2.5 text-gray-300 font-bold text-sm">vs.</div>
          <Select
            label="Compare to"
            value={compareMode}
            options={[
              { value: 'prev_period', label: 'Previous Period' },
              { value: 'prev_year',   label: 'Previous Year'   },
              { value: 'custom',      label: 'Custom Range'    },
            ]}
            onChange={(v) => handleCompareMode(v as CompareMode)}
          />
          {compareMode === 'custom' && (
          <>
            <DateInput label="Comp From" value={customCompStart} onChange={(v) => { setCustomCompStart(v); }} />
            <DateInput label="Comp To"   value={customCompEnd}   onChange={(v) => { setCustomCompEnd(v); }} />
            <button
              onClick={() => apply()}
              className="self-end flex items-center gap-2 bg-brand-forest text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-brand-forest/90 transition-colors shadow-sm"
            >
              Apply
            </button>
          </>
          )}
        </>}

        {/* Channel */}
        {sourceMediumOptions.length > 0 ? (
          <SourceMediumSelect
            value={sourceMediumOptions.some((option) => option.value === selectedSourceMedium) ? selectedSourceMedium : 'all'}
            options={[
              { value: 'all', label: 'All Source / Medium' },
              ...sourceMediumOptions.map((option) => ({
                value: option.value,
                label: option.label,
              })),
            ]}
            onChange={handleSourceMedium}
          />
        ) : showChannel && (
          <Select
            label="Channel"
            value={channel}
            options={channelOptions ?? [
              { value: 'all',    label: 'All Channels' },
              { value: 'Google', label: 'Google Ads'   },
              { value: 'Meta',   label: 'Meta Ads'     },
            ]}
            onChange={handleChannel}
          />
        )}

        {extraFilters}

        {/* Product filter */}
        {productOptions.length > 0 && (
          <Select
            label="Product"
            value={product}
            options={productOptions}
            onChange={handleProduct}
          />
        )}

        {/* Focus — overall page only */}
        {showFocus && (
          <Select
            label="Focus"
            value={focus}
            options={[
              { value: 'all',   label: 'All Segments' },
              { value: 'SMB',   label: 'SMB'          },
              { value: 'ABM',   label: 'ABM'          },
              { value: 'FD360', label: 'Compliance'   },
            ]}
            onChange={handleFocus}
          />
        )}
      </div>

      {/* Comparison label */}
      {showCompare && (compareMode !== 'custom' || effectiveFilters) && resolvedComp.compStart && (
        <p className="mt-2 ml-1 text-xs text-gray-400">
          Comparing{' '}
          <span className="font-semibold text-gray-500">{fmtDate(start)} – {fmtDate(end)}</span>
          {' '}vs.{' '}
          <span className="font-semibold text-gray-500">{fmtDate(resolvedComp.compStart)} – {fmtDate(resolvedComp.compEnd)}</span>
        </p>
      )}
    </div>
  );
}

export default function FilterBar(props: FilterBarProps) {
  return (
    <Suspense fallback={<FilterBarSkeleton />}>
      <FilterBarInner {...props} />
    </Suspense>
  );
}
