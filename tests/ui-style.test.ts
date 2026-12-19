// Contrast of the four styles (eight palettes), the style helper and the Glass style's
// persistence, fallbacks and translucent panes.
// Reads the CSS files, so a colour change that breaks WCAG AA fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { effectiveTheme, isUiStyle, UI_STYLES } from '../src/lib/ui-style.ts';

const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const palettes = readFileSync(new URL('../src/styles/palettes.css', import.meta.url), 'utf8');
const glass = readFileSync(new URL('../src/styles/glass.css', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8');

/** Token map of the first block whose selector (whitespace-normalised) equals `selector`. */
function block(css: string, selector: string): Record<string, string> {
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    const sel = m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
    if (sel === selector) {
      const out: Record<string, string> = {};
      for (const d of m[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]!] = d[2]!.trim();
      return out;
    }
  }
  throw new Error(`no block ${selector}`);
}

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

const base = block(tokens, ':root');
const sets: Record<string, Record<string, string>> = {
  'taunus light': base,
  'taunus dark': { ...base, ...block(tokens, ':root[data-theme="dark"]') },
  'mist light': { ...base, ...block(palettes, ':root[data-style="mist"]') },
  'mist dark': { ...base, ...block(palettes, ':root[data-style="mist"]'), ...block(palettes, ':root[data-style="mist"][data-theme="dark"]') },
  'evening': { ...base, ...block(palettes, ':root[data-style="evening"]'), ...block(palettes, ':root[data-style="evening"][data-theme]') },
  'glass light': { ...base, ...block(glass, ':root[data-style="glass"]') },
  'glass dark': { ...base, ...block(glass, ':root[data-style="glass"]'), ...block(glass, ':root[data-style="glass"][data-theme="dark"]') },
  'glass system dark': { ...base, ...block(glass, ':root[data-style="glass"]'), ...block(glass, ':root[data-style="glass"][data-theme="system"]') },
};

for (const [name, t] of Object.entries(sets)) {
  const c = (k: string) => {
    const v = t[`--color-${k}`];
    assert.match(v ?? '', /^#[0-9a-f]{6}$/i, `${name}: --color-${k} is a hex colour (got ${v})`);
    return v!;
  };
  test(`${name}: text on backgrounds is at least 4.5:1`, () => {
    for (const fg of ['text', 'text-secondary', 'text-muted', 'accent-text'])
      for (const bg of ['bg', 'surface', 'surface-hover', 'surface-selected'])
        assert.ok(ratio(c(fg), c(bg)) >= 4.5, `${fg} on ${bg}: ${ratio(c(fg), c(bg)).toFixed(2)}`);
  });
  test(`${name}: buttons and borders`, () => {
    assert.ok(ratio(c('on-accent'), c('accent-solid')) >= 4.5, 'on-accent on accent-solid');
    for (const bg of ['bg', 'surface']) assert.ok(ratio(c('border-strong'), c(bg)) >= 3, `border-strong on ${bg}`);
  });
}

test('style helper', () => {
  assert.deepEqual([...UI_STYLES], ['taunus', 'mist', 'evening', 'glass']);
  assert.ok(isUiStyle('evening') && isUiStyle('glass') && !isUiStyle('x') && !isUiStyle(undefined) && !isUiStyle(3));
  assert.ok(!isUiStyle('constructor') && !isUiStyle('Glass'));
  assert.equal(effectiveTheme({ style: 'evening', theme: 'light' }), 'dark');
  assert.equal(effectiveTheme({ style: 'taunus', theme: 'light' }), 'light');
});

test('glass follows light, dark and system (only evening is forced dark)', () => {
  for (const theme of ['light', 'dark', 'system'] as const)
    assert.equal(effectiveTheme({ style: 'glass', theme }), theme);
});

// ---------- Glass: dark blocks, translucent panes, fallbacks ----------

test('glass: both dark blocks are identical', () => {
  assert.deepEqual(
    block(glass, ':root[data-style="glass"][data-theme="system"]'),
    block(glass, ':root[data-style="glass"][data-theme="dark"]'),
  );
});

type Rgb = [number, number, number];

/** "#rrggbb" or "rgb(r g b / a)" as [r, g, b, a]. */
function parseColour(v: string): [number, number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+))?\s*\)$/.exec(v);
  assert.ok(m, `cannot parse colour ${v}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}

/** `top` (with alpha) painted over the opaque `under`, in sRGB like browsers do. */
function over(top: [number, number, number, number], under: Rgb): Rgb {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i]! * a + under[i]! * (1 - a)) as Rgb;
}

const lumRgb = (c: Rgb) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratioRgb = (a: Rgb, b: Rgb) => {
  const [x, y] = [lumRgb(a), lumRgb(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};
const rgbOf = (v: string): Rgb => parseColour(v).slice(0, 3) as Rgb;

for (const [name, t] of [['glass light', sets['glass light']!], ['glass dark', sets['glass dark']!]] as const) {
  const stops = ['base', 'a', 'b', 'c'].map((k) => ({ k, rgb: rgbOf(t[`--glass-mesh-${k}`]!) }));
  const lit = [...t['--glass-lit']!.matchAll(/rgb\([^)]*\)/g)].map((m) => parseColour(m[0]));
  assert.equal(lit.length, 2, `${name}: --glass-lit has two colour stops`);

  test(`${name}: text stays at least 4.5:1 on every translucent pane over every mesh stop`, () => {
    for (const stop of stops) {
      const pane = over(parseColour(t['--glass-pane']!), stop.rgb);
      const layers: Record<string, Rgb> = {
        pane,
        'card on pane': over(parseColour(t['--glass-card']!), pane),
        'bar on pane': over(parseColour(t['--glass-bar']!), pane),
        'hover on pane': over(parseColour(t['--glass-hover']!), pane),
        'selected on pane': over(parseColour(t['--glass-selected']!), pane),
        'lit start on pane': over(lit[0]!, pane),
        'lit end on pane': over(lit[1]!, pane),
      };
      for (const [layer, bg] of Object.entries(layers))
        for (const fg of ['text', 'text-secondary', 'text-muted', 'accent-text']) {
          const r = ratioRgb(rgbOf(t[`--color-${fg}`]!), bg);
          assert.ok(r >= 4.5, `${name}: ${fg} on ${layer} over mesh ${stop.k}: ${r.toFixed(2)}`);
        }
      const rail = over(parseColour(t['--glass-rail']!), stop.rgb);
      for (const fg of ['rail-text', 'rail-text-active'])
        assert.ok(ratioRgb(rgbOf(t[`--color-${fg}`]!), rail) >= 4.5, `${name}: ${fg} on rail over mesh ${stop.k}`);
    }
  });

  test(`${name}: the opaque fallbacks keep text readable and the actions are legible`, () => {
    for (const bg of ['pane', 'card', 'bar'])
      for (const fg of ['text', 'text-secondary', 'text-muted', 'accent-text'])
        assert.ok(ratioRgb(rgbOf(t[`--color-${fg}`]!), rgbOf(t[`--glass-${bg}-solid`]!)) >= 4.5, `${name}: ${fg} on ${bg}-solid`);
    // The action gradient carries on-accent text in every stop.
    for (const m of t['--glass-action']!.matchAll(/#[0-9a-f]{6}/gi))
      assert.ok(ratioRgb(rgbOf(t['--color-on-accent']!), rgbOf(m[0])) >= 4.5, `${name}: on-accent on action stop ${m[0]}`);
    assert.ok(ratioRgb(rgbOf(t['--color-rail-compose-text']!), rgbOf(t['--color-rail-compose']!)) >= 4.5, `${name}: compose label`);
    assert.ok(ratioRgb(rgbOf(t['--color-rail-badge-text']!), rgbOf(t['--color-rail-badge']!)) >= 4.5, `${name}: rail badge`);
  });
}

test('glass: opaque fallbacks exist for reduced transparency, forced colours and no backdrop-filter', () => {
  assert.match(glass, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/);
  assert.match(glass, /@media \(prefers-reduced-transparency: reduce\)/);
  assert.match(glass, /@media \(forced-colors: active\)/);
  // Each fallback swaps the translucent panes for their opaque twins and turns the blur off.
  const fallbacks = glass.split(/@supports not|@media \(prefers-reduced-transparency|@media \(forced-colors/).slice(1);
  assert.equal(fallbacks.length, 3);
  for (const f of fallbacks) {
    assert.match(f, /--glass-pane:\s*(var\(--glass-pane-solid\)|Canvas)/);
    assert.match(f, /--glass-blur:\s*none/);
  }
  // The fallbacks must out-rank the dark blocks, which have specificity (0,3,0).
  assert.equal((glass.match(/:root:root\[data-style="glass"\]\[data-theme\]/g) ?? []).length, 3);
});

test('glass: no backdrop blur on list rows', () => {
  const row = readFileSync(new URL('../src/components/list/thread-row.module.css', import.meta.url), 'utf8');
  assert.ok(!/backdrop-filter/.test(row));
});

// ---------- Persistence before paint (the inline script in layout.tsx) ----------

/** Runs the boot script from layout.tsx against a fake document and storage. */
function boot(stored: unknown): Record<string, string | undefined> {
  const m = /const uiBootScript = `((?:\\`|[^`])*)`;/.exec(layout);
  assert.ok(m, 'uiBootScript found in layout.tsx');
  assert.match(layout, /UI_STYLES\.map\(/, 'the boot script is built from UI_STYLES');
  const list = UI_STYLES.map((s) => '`' + s + '`').join(',');
  const script = m[1]!.replace(/\\`/g, '`').replace('${bootStyles}', list);
  const attrs: Record<string, string> = {};
  const root = { lang: 'en', setAttribute: (k: string, v: string) => void (attrs[k] = v) };
  const storage = { getItem: () => (stored === undefined ? null : typeof stored === 'string' ? stored : JSON.stringify(stored)) };
  new Function('document', 'localStorage', script)({ documentElement: root }, storage);
  return { ...attrs, lang: root.lang };
}

test('boot script: glass is restored before paint and follows light / dark / system', () => {
  assert.deepEqual(
    [boot({ style: 'glass', theme: 'light' })['data-style'], boot({ style: 'glass', theme: 'light' })['data-theme']],
    ['glass', 'light'],
  );
  assert.equal(boot({ style: 'glass', theme: 'dark' })['data-theme'], 'dark');
  assert.equal(boot({ style: 'glass', theme: 'system' })['data-theme'], 'system');
  assert.equal(boot({ style: 'glass' })['data-theme'], 'system');
  assert.equal(boot({ style: 'glass', theme: 'nope' })['data-theme'], 'system');
  assert.equal(boot({ style: 'glass', density: 'compact', language: 'de' })['data-density'], 'compact');
  assert.equal(boot({ style: 'glass', language: 'de' }).lang, 'de');
});

test('boot script: the other styles are unchanged and bad values fall back to Taunus', () => {
  assert.equal(boot({ style: 'mist', theme: 'dark' })['data-style'], 'mist');
  assert.equal(boot({ style: 'evening', theme: 'light' })['data-theme'], 'dark');
  for (const stored of [undefined, { style: 'x' }, { style: 'Glass' }, { style: 7 }, null]) {
    const r = boot(stored);
    assert.equal(r['data-style'], 'taunus');
    assert.equal(r['data-theme'], 'system');
  }
  // Unreadable storage: nothing is changed, the server-rendered defaults stay (Taunus, system).
  const broken = boot('not json');
  assert.equal(broken['data-style'], undefined);
  assert.equal(broken['data-theme'], undefined);
});
