import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { transformSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { FilterBarProps } from './FilterBar';

const require = createRequire(import.meta.url);
// Fix only this VM's clock: real date helpers still calculate every range.
class FixedDate extends Date {
  constructor(...args: unknown[]) {
    if (args.length === 0) super('2026-12-18T12:00:00Z');
    else super(...args as [string]);
  }
  static now() { return new Date('2026-12-18T12:00:00Z').getTime(); }
}
const effectiveFilters = {
  start: '2026-12-01', end: '2026-12-17',
  comp_start: '2026-11-01', comp_end: '2026-11-17', channel: 'all',
};
const channelOptions = [
  { value: 'all', label: 'All Channels' },
  { value: 'google', label: 'Google Ads' },
  { value: 'meta', label: 'Meta Ads' },
  { value: 'linkedin', label: 'LinkedIn Ads' },
  { value: 'reddit', label: 'Reddit Ads' },
];

function loadFilterBar(navigation: object, react: object = React) {
  const cache = new Map<string, unknown>();
  function load(url: URL): unknown {
    if (cache.has(url.href)) return cache.get(url.href);
    const fixture = { exports: {} };
    const code = transformSync(readFileSync(url, 'utf8'), {
      loader: url.pathname.endsWith('.tsx') ? 'tsx' : 'ts', format: 'cjs', jsx: 'automatic',
    }).code;
    vm.runInNewContext(code, {
      module: fixture, exports: fixture.exports, URLSearchParams, Date: FixedDate, Intl,
      window: { innerWidth: 1280, innerHeight: 800 },
      require: (id: string) => {
        if (id === 'react') return react;
        if (id === 'next/navigation') return navigation;
        if (id === '@/lib/utils') return { cn: (...v: unknown[]) => v.filter(Boolean).join(' ') };
        if (id.startsWith('@/lib/')) return load(new URL(`../lib/${id.slice('@/lib/'.length)}.ts`, import.meta.url));
        return require(id);
      },
    }, { filename: url.pathname });
    cache.set(url.href, fixture.exports);
    return fixture.exports;
  }
  return (load(new URL('./FilterBar.tsx', import.meta.url)) as { default: React.ComponentType<FilterBarProps> }).default;
}

function ssr(props: FilterBarProps = {}, query = '') {
  const FilterBar = loadFilterBar({
    useRouter: () => ({ push() {} }), usePathname: () => '/dashboard/barbri/pe',
    useSearchParams: () => new URLSearchParams(query),
  });
  return renderToStaticMarkup(React.createElement(FilterBar, props));
}
const visibleText = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// Capture real JSX and handlers without a DOM dependency. Only React hooks and
// Next navigation are substituted; FilterBar, its child controls, and date logic
// execute unchanged. Hook slots persist across event-triggered rerenders.
type Element = React.ReactElement<{
  children?: React.ReactNode;
  value?: string;
  type?: string;
  ref?: { current: unknown };
  onClick: () => void;
  onChange: (event: { target: { value: string } }) => void;
}>;
function interactive(props: FilterBarProps = {}, query = '') {
  const params = new URLSearchParams(query);
  const pushes: string[] = [];
  const slots = new Map<string, unknown[]>();
  let active: unknown[] = [];
  let cursor = 0;
  const hooks = {
    ...React,
    useState(initial: unknown) {
      const state = active;
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], (value: unknown) => {
        state[index] = typeof value === 'function' ? value(state[index]) : value;
      }];
    },
    useRef(initial: unknown) {
      const index = cursor++;
      if (!(index in active)) active[index] = { current: initial };
      return active[index];
    },
    useEffect() {}, // SSR-like: tests explicitly remount for navigation snapshots.
    useMemo: (fn: () => unknown) => fn(),
    useCallback: (fn: unknown) => fn,
  };
  const FilterBar = loadFilterBar({
    useRouter: () => ({ push: (url: string) => pushes.push(url) }),
    usePathname: () => '/dashboard/barbri/pe', useSearchParams: () => params,
  }, hooks);
  function expand(node: React.ReactNode, path: string): React.ReactNode {
    if (Array.isArray(node)) return node.map((child, i) => expand(child, `${path}.${i}`));
    if (!React.isValidElement(node)) return node;
    const element = node as Element;
    if (typeof element.type === 'function') {
      active = slots.get(path) ?? [];
      slots.set(path, active);
      cursor = 0;
      return expand((element.type as (p: object) => React.ReactNode)(element.props), `${path}.render`);
    }
    const children = expand(element.props.children, `${path}.children`);
    if (typeof element.type !== 'string') return children;
    if (element.props.ref) element.props.ref.current = { getBoundingClientRect: () => ({ left: 20, bottom: 80 }) };
    return React.cloneElement(element, {}, children);
  }
  let tree: React.ReactNode;
  const render = () => { tree = expand(React.createElement(FilterBar, props), 'root'); };
  function nodes(predicate: (node: Element) => boolean): Element[] {
    const found: Element[] = [];
    function walk(node: React.ReactNode) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!React.isValidElement(node)) return;
      const element = node as Element;
      if (predicate(element)) found.push(element);
      walk(element.props.children);
    }
    walk(tree);
    return found;
  }
  function text(node: React.ReactNode): string {
    if (Array.isArray(node)) return node.map(text).join('');
    if (React.isValidElement(node)) return text((node as Element).props.children);
    return node == null || typeof node === 'boolean' ? '' : String(node);
  }
  function select(label: string) {
    const group = nodes(n => n.type === 'div' && React.Children.toArray(n.props.children).some(
      child => React.isValidElement(child) && child.type === 'label' && text(child) === label,
    ));
    assert.equal(group.length, 1, `one ${label} control`);
    const controls: Element[] = [];
    function walk(node: React.ReactNode) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!React.isValidElement(node)) return;
      if (node.type === 'select') controls.push(node as Element);
      else walk((node as Element).props.children);
    }
    walk(group[0]);
    assert.equal(controls.length, 1);
    return controls[0];
  }
  render();
  return {
    pushes, nodes, select,
    text: () => text(tree),
    change(label: string, value: string) { select(label).props.onChange({ target: { value } }); render(); },
    click(label: string) {
      const buttons = nodes(n => n.type === 'button' && text(n).trim() === label);
      assert.equal(buttons.length, 1, `one ${label} button`);
      buttons[0].props.onClick(); render();
    },
    openDatePicker() {
      const button = nodes(n => n.type === 'button')[0];
      button.props.onClick(); render();
    },
    lastParams() {
      assert.ok(pushes.length, 'interaction must navigate');
      const url = new URL(pushes.at(-1)!, 'https://local.invalid');
      assert.equal(url.pathname, '/dashboard/barbri/pe');
      return url.searchParams;
    },
  };
}

function assertWindow(params: URLSearchParams, expected: typeof effectiveFilters) {
  for (const [key, value] of Object.entries(expected)) assert.equal(params.get(key), value, key);
}

test('real SSR displays effective MTD and prior-month matched dates, not rolling defaults', () => {
  const html = ssr({ effectiveFilters, channelOptions });
  const text = visibleText(html);
  for (const label of ['Filters', 'Date Range', 'Compare to', 'Channel', 'Comparing']) assert.ok(text.includes(label), label);
  assert.match(text, /Comparing Dec 1, 2026 – Dec 17, 2026 vs\. Nov 1, 2026 – Nov 17, 2026/);
  assert.doesNotMatch(html, /type="date"/);
  assert.doesNotMatch(text, /Last 30 days|Nov 18, 2026/);
});

test('effective channel options and selected channel render through the real select', () => {
  const ui = interactive({ effectiveFilters: { ...effectiveFilters, channel: 'reddit' }, channelOptions });
  const control = ui.select('Channel');
  assert.equal(control.props.value, 'reddit');
  assert.deepEqual(React.Children.toArray(control.props.children).map(n => [(n as Element).props.value, (n as Element).props.children]), channelOptions.map(o => [o.value, o.label]));
});

test('channel-only navigation preserves exact effective comparison dates and unrelated URL state', () => {
  const ui = interactive({ effectiveFilters, channelOptions }, 'tab=campaigns&source=bookmark');
  ui.change('Channel', 'google');
  assertWindow(ui.lastParams(), { ...effectiveFilters, channel: 'google' });
  assert.equal(ui.lastParams().get('tab'), 'campaigns');
  assert.equal(ui.lastParams().get('source'), 'bookmark');
});

test('explicit URL ranges and channel override effective defaults in rendering and navigation', () => {
  const query = 'start=2026-10-02&end=2026-10-09&comp_start=2026-08-03&comp_end=2026-08-10&channel=meta';
  assert.match(visibleText(ssr({ effectiveFilters, channelOptions }, query)), /Comparing Oct 2, 2026 – Oct 9, 2026 vs\. Aug 3, 2026 – Aug 10, 2026/);
  const ui = interactive({ effectiveFilters, channelOptions }, query);
  assert.equal(ui.select('Channel').props.value, 'meta');
  ui.change('Channel', 'reddit');
  assertWindow(ui.lastParams(), { start: '2026-10-02', end: '2026-10-09', comp_start: '2026-08-03', comp_end: '2026-08-10', channel: 'reddit' });
});

test('choosing a new date preset recomputes comparison instead of carrying effective prior-month dates', () => {
  const ui = interactive({ effectiveFilters, channelOptions });
  ui.openDatePicker();
  ui.click('Last 7 days');
  assertWindow(ui.lastParams(), { start: '2026-12-11', end: '2026-12-17', comp_start: '2026-12-04', comp_end: '2026-12-10', channel: 'all' });
});

for (const [mode, start, end] of [
  ['prev_period', '2026-11-14', '2026-11-30'],
  ['prev_year', '2025-12-01', '2025-12-17'],
]) {
  test(`explicit ${mode} comparison recomputes from effective primary dates`, () => {
    const ui = interactive({ effectiveFilters, channelOptions });
    ui.change('Compare to', mode);
    assertWindow(ui.lastParams(), { ...effectiveFilters, comp_start: start, comp_end: end });
    assert.equal(ui.lastParams().get('compare'), mode);
  });
}

test('custom comparison date inputs require explicit Custom selection and Apply preserves edits', () => {
  const ui = interactive({ effectiveFilters, channelOptions });
  assert.equal(ui.nodes(n => n.type === 'input' && n.props.type === 'date').length, 0);
  ui.change('Compare to', 'custom');
  assert.equal(ui.pushes.length, 0, 'custom selection waits for Apply');
  const inputs = ui.nodes(n => n.type === 'input' && n.props.type === 'date');
  assert.equal(inputs.length, 2);
  assert.deepEqual(inputs.map(n => n.props.value), ['2026-11-01', '2026-11-17']);
  inputs[0].props.onChange({ target: { value: '2026-09-02' } });
  inputs[1].props.onChange({ target: { value: '2026-09-18' } });
  // Refresh the captured event closures after local state edits.
  ui.change('Compare to', 'custom');
  ui.click('Apply');
  assertWindow(ui.lastParams(), { ...effectiveFilters, comp_start: '2026-09-02', comp_end: '2026-09-18' });
  assert.equal(ui.lastParams().get('compare'), 'custom');
});

test('non-opted-in CBA/Kinsey-style consumers keep last30, previous-period and standard channels', () => {
  const html = ssr();
  assert.match(visibleText(html), /Last 30 days/);
  assert.match(visibleText(html), /Comparing Nov 18, 2026 – Dec 17, 2026 vs\. Oct 19, 2026 – Nov 17, 2026/);
  assert.doesNotMatch(html, /type="date"/);
  const ui = interactive();
  assert.deepEqual(React.Children.toArray(ui.select('Channel').props.children).map(n => (n as Element).props.value), ['all', 'Google', 'Meta']);
  ui.change('Channel', 'Google');
  assertWindow(ui.lastParams(), { start: '2026-11-18', end: '2026-12-17', comp_start: '2026-10-19', comp_end: '2026-11-17', channel: 'Google' });
});

test('legacy URL comparison modes and optional control visibility remain unchanged', () => {
  const query = 'start=2026-10-02&end=2026-10-09&compare=prev_year&channel=Meta';
  const html = ssr({}, query);
  assert.match(visibleText(html), /Comparing Oct 2, 2026 – Oct 9, 2026 vs\. Oct 2, 2025 – Oct 9, 2025/);
  const ui = interactive({}, query);
  ui.change('Channel', 'Google');
  assertWindow(ui.lastParams(), { start: '2026-10-02', end: '2026-10-09', comp_start: '2025-10-02', comp_end: '2025-10-09', channel: 'Google' });
  const hidden = visibleText(ssr({ showCompare: false, showChannel: false }));
  assert.match(hidden, /Filters/);
  assert.doesNotMatch(hidden, /Compare to|Comparing|Channel/);
});
