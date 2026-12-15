// Contrast of the three styles (five palettes) and the style helper.
// Reads the CSS files, so a colour change that breaks WCAG AA fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { effectiveTheme, isUiStyle, UI_STYLES } from '../src/lib/ui-style.ts';

const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const palettes = readFileSync(new URL('../src/styles/palettes.css', import.meta.url), 'utf8');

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
  assert.deepEqual([...UI_STYLES], ['taunus', 'mist', 'evening']);
  assert.ok(isUiStyle('evening') && !isUiStyle('x'));
  assert.equal(effectiveTheme({ style: 'evening', theme: 'light' }), 'dark');
  assert.equal(effectiveTheme({ style: 'taunus', theme: 'light' }), 'light');
});
