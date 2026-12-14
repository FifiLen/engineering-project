import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTRAST_MIN, CONTRAST_PAIRS, UI_COLORS, contrastRatio, type UiColorScheme } from './theme.js';

const repoFile = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const schemes: UiColorScheme[] = ['light', 'dark'];

describe('kontrast', () => {
  it('liczy kontrast według WCAG 2.2', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
    // Wartości z przeglądu ICK (docs/obrona/ick.md, „Kontrast tokenów”).
    expect(contrastRatio('#2B3FF5', '#16181D')).toBeCloseTo(2.65, 2);
    expect(contrastRatio('#FFFFFF', '#2B3FF5')).toBeCloseTo(6.7, 1);
    expect(contrastRatio('#6B6E75', '#EDEDE9')).toBeCloseTo(4.35, 2);
  });

  it.each(schemes)('pary tokenów w trybie %s spełniają progi WCAG', (scheme) => {
    const colors = UI_COLORS[scheme];
    const failing = CONTRAST_PAIRS.map((p) => ({ ...p, ratio: contrastRatio(colors[p.fg], colors[p.bg]) }))
      .filter((p) => p.ratio < CONTRAST_MIN[p.role])
      .map((p) => `${p.fg} na ${p.bg} (${p.role}): ${p.ratio.toFixed(2)}:1 · ${p.where}`);
    expect(failing).toEqual([]);
  });

  it('pary nie powtarzają się', () => {
    const keys = CONTRAST_PAIRS.map((p) => `${p.fg}/${p.bg}/${p.role}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('kopie tokenów', () => {
  it('są kopią docs/projekt/tokens.json', () => {
    const tokens = JSON.parse(repoFile('docs/projekt/tokens.json'));
    expect(tokens.color.light).toEqual(UI_COLORS.light);
    expect(tokens.color.dark).toEqual(UI_COLORS.dark);
  });

  it('oba tryby mają te same nazwy', () => {
    expect(Object.keys(UI_COLORS.dark).sort()).toEqual(Object.keys(UI_COLORS.light).sort());
  });

  it('zmienne CSS panelu i strony (apps/web/app/globals.css) mają te same wartości', () => {
    const css = repoFile('apps/web/app/globals.css');
    const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
    const vars = (block: string) =>
      Object.fromEntries(
        [...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]!.toUpperCase()]),
      );
    const light = vars(css.slice(0, darkStart));
    const dark = { ...light, ...vars(css.slice(darkStart)) };
    const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    for (const scheme of schemes) {
      const expected = Object.fromEntries(Object.entries(UI_COLORS[scheme]).map(([k, v]) => [kebab(k), v]));
      const actual = scheme === 'light' ? light : dark;
      expect(Object.fromEntries(Object.keys(expected).map((k) => [k, actual[k]]))).toEqual(expected);
    }
    // Kolory spoza tokenów nie wracają do zmiennych CSS (ICK U9: --checkbox, --neutral-tint poza tokens.json).
    const known = new Set(Object.keys(UI_COLORS.light).map(kebab));
    expect(Object.keys(light).filter((k) => !known.has(k))).toEqual([]);
  });
});
