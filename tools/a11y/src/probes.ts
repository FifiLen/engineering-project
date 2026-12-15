/**
 * Próby, których axe-core nie robi (iteracja 9, zestawienie ICK):
 * - klawiatura (panel i strona): przejście klawiszem Tab z zapisem, czy fokus jest widoczny (WCAG 2.4.7),
 *   czy element ma nazwę (4.1.2) i czy pierwszy przystanek to odnośnik „przejdź do treści” (2.4.1);
 * - cele dotykowe (aplikacja): elementy interaktywne mniejsze niż 44 × 44 px z design systemu (WCAG 2.5.8 wymaga 24).
 * Funkcje przekazywane do `page.evaluate` działają w przeglądarce (stąd `lib: DOM` w tsconfig).
 */
import type { Page } from 'playwright-core';

export interface FocusStop {
  tag: string;
  role: string | null;
  name: string;
  indicator: boolean;
  selector: string;
}

export interface KeyboardProbe {
  stops: number;
  /** Fokus wrócił na początek strony przed limitem przystanków (cała strona przejrzana). */
  cycled: boolean;
  first: string | null;
  withoutIndicator: FocusStop[];
  withoutName: FocusStop[];
}

export interface TargetProbe {
  interactive: number;
  below44: { name: string; width: number; height: number; selector: string }[];
  below24: number;
}

const MAX_STOPS = 80;

/** Style, którymi strona może pokazać fokus; porównanie ze stanem przed fokusem. */
const FOCUS_PROPS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderColor', 'backgroundColor'];

export async function keyboardProbe(page: Page): Promise<KeyboardProbe> {
  // tsx (esbuild z `keepNames`) dokleja `__name(...)` do funkcji nazwanych, których w przeglądarce nie ma.
  await page.evaluate('globalThis.__name ??= (fn) => fn');
  await page.evaluate((props) => {
    // Najpierw bez fokusu: pole z `autoFocus` w stanie wyjściowym ukryłoby zmianę stylu.
    (document.activeElement as HTMLElement | null)?.blur();
    const baseline = new Map<Element, string>();
    const snapshot = (el: Element): string => {
      const s = getComputedStyle(el) as unknown as Record<string, string>;
      return props.map((p) => s[p]).join('|');
    };
    // Element i trzech przodków: ramka `:focus-within` bywa na dalszym przodku (edytor Markdown, `.md-box`).
    const chain = (el: Element): string => {
      const parts: string[] = [];
      for (let node: Element | null = el, depth = 0; node && depth < 4; node = node.parentElement, depth++)
        parts.push(snapshot(node));
      return parts.join('#');
    };
    for (const el of document.querySelectorAll(
      'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]',
    ))
      baseline.set(el, chain(el));
    (window as unknown as { __a11yBaseline: Map<Element, string> }).__a11yBaseline = baseline;
    window.scrollTo(0, 0);
  }, FOCUS_PROPS);

  const stops: FocusStop[] = [];
  let cycled = false;
  let firstElement: string | null = null;
  for (let i = 0; i < MAX_STOPS; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate((props) => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const snapshot = (node: Element): string => {
        const s = getComputedStyle(node) as unknown as Record<string, string>;
        return props.map((p) => s[p]).join('|');
      };
      const baseline = (window as unknown as { __a11yBaseline: Map<Element, string> }).__a11yBaseline.get(el);
      const parts: string[] = [];
      for (let node: Element | null = el, depth = 0; node && depth < 4; node = node.parentElement, depth++)
        parts.push(snapshot(node));
      const now = parts.join('#');
      const s = getComputedStyle(el);
      const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
      // Ostatni przystanek pola daty w Chrome to przycisk kalendarza w cieniu pola: `:focus` nie pasuje
      // wtedy do pola, a przycisk ma własną obwódkę przeglądarki (sprawdzone ręcznie 15 grudnia 2026).
      const datePicker =
        el instanceof HTMLInputElement &&
        ['date', 'datetime-local', 'time', 'month', 'week'].includes(el.type) &&
        !el.matches(':focus');
      const indicator = outline || datePicker || (baseline !== undefined ? baseline !== now : s.boxShadow !== 'none');
      const labelledBy = el.getAttribute('aria-labelledby');
      const labelText = labelledBy
        ? labelledBy
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
        : '';
      const input = el as HTMLInputElement;
      const name =
        (el.getAttribute('aria-label') ?? labelText ?? '').trim() ||
        (input.labels?.[0]?.textContent ?? '').trim() ||
        (el.textContent ?? '').trim() ||
        (el.getAttribute('title') ?? '').trim() ||
        (input.placeholder ?? '').trim();
      const id = el.id ? `#${el.id}` : '';
      const cls =
        typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
      return {
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role'),
        name: name.replace(/\s+/g, ' ').slice(0, 60),
        indicator,
        selector: `${el.tagName.toLowerCase()}${id}${cls}`.slice(0, 120),
        key: `${el.tagName}${id}${cls}${name.slice(0, 30)}${Math.round(el.getBoundingClientRect().top + window.scrollY)}`,
      };
    }, FOCUS_PROPS);
    if (!stop) continue;
    if (i > 0 && firstElement === stop.key) {
      cycled = true;
      break;
    }
    firstElement ??= stop.key;
    stops.push({ tag: stop.tag, role: stop.role, name: stop.name, indicator: stop.indicator, selector: stop.selector });
  }
  const unique = (list: FocusStop[]): FocusStop[] => {
    const seen = new Set<string>();
    return list.filter((s) => (seen.has(s.selector) ? false : (seen.add(s.selector), true)));
  };
  return {
    stops: stops.length,
    cycled,
    first: stops[0] ? `${stops[0].tag}: ${stops[0].name}` : null,
    withoutIndicator: unique(stops.filter((s) => !s.indicator)),
    withoutName: unique(stops.filter((s) => !s.name)),
  };
}

export async function targetProbe(page: Page): Promise<TargetProbe> {
  return page.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll(
        'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"]',
      ),
    ].filter((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    });
    // Element wewnątrz większego celu (np. tekst w przycisku z rolą) się nie liczy.
    const outer = nodes.filter((el) => !nodes.some((other) => other !== el && other.contains(el)));
    const below44 = outer
      .map((el) => {
        const r = el.getBoundingClientRect();
        const id = el.id ? `#${el.id}` : '';
        return {
          name: (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50),
          width: Math.round(r.width),
          height: Math.round(r.height),
          selector: `${el.tagName.toLowerCase()}${id}[role=${el.getAttribute('role') ?? ''}]`,
        };
      })
      .filter((t) => t.width < 44 || t.height < 44);
    return {
      interactive: outer.length,
      below44,
      below24: below44.filter((t) => t.width < 24 || t.height < 24).length,
    };
  });
}
