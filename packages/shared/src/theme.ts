/**
 * Kolory interfejsu w obu trybach (ADR 0007, ADR 0087), kopia sekcji `color.light` i `color.dark`
 * z `docs/projekt/tokens.json`. Aplikacja bierze je stąd (`apps/mobile/src/theme/tokens.ts`), panel i strona mają
 * kopię w zmiennych CSS (`apps/web/app/globals.css`); zgodność obu kopii i kontrast par z `CONTRAST_PAIRS` pilnuje
 * test (`theme.test.ts`), więc zmiana palety poniżej progu zatrzymuje CI.
 *
 * Role kolorów akcji: `accent` to tło przycisków z tekstem `onAccent`; `accentText` to tekst, ikony linii, obwódka
 * fokusu, obramowanie wybranego elementu i drobne wskaźniki (w trybie ciemnym jaśniejszy, bo kobalt ma na ciemnym
 * tle 2,4–2,7:1). `lineStrong` to obramowanie pól i pól wyboru (WCAG 1.4.11), `line` to linie podziału.
 */
export const UI_COLORS = {
  light: {
    bg: '#F6F6F3',
    surface: '#FFFFFF',
    line: '#E3E3DE',
    lineStrong: '#8A8C93',
    neutralTint: '#F2F2EF',
    ink: '#16181D',
    muted: '#6B6E75',
    accent: '#2B3FF5',
    accentPressed: '#1A2AC0',
    accentText: '#2B3FF5',
    accentTint: '#EEF0FE',
    onAccent: '#FFFFFF',
    warning: '#8F5500',
    warningTint: '#FFF1DB',
    danger: '#C62F2F',
    dangerTint: '#FDEFEF',
    map: '#EFEFEC',
  },
  dark: {
    bg: '#16181D',
    surface: '#1F2229',
    line: '#2E323B',
    lineStrong: '#737781',
    neutralTint: '#2E323B',
    ink: '#F6F6F3',
    muted: '#A3A6AD',
    accent: '#2B3FF5',
    accentPressed: '#1A2AC0',
    accentText: '#7A88FF',
    accentTint: '#21264A',
    onAccent: '#FFFFFF',
    warning: '#F2B455',
    warningTint: '#3A2E1A',
    danger: '#FF7A70',
    dangerTint: '#3D2224',
    map: '#121418',
  },
} as const;

export type UiColorScheme = keyof typeof UI_COLORS;
export type UiColorName = keyof (typeof UI_COLORS)['light'];

/** Luminancja względna koloru `#RRGGBB` (WCAG 2.2). */
export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Kolor spoza formatu #RRGGBB: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(match[1]!.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrast dwóch kolorów (od 1 do 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Progi WCAG 2.2 AA: tekst (1.4.3) i elementy interfejsu oraz grafika potrzebna do ich rozpoznania (1.4.11). */
export const CONTRAST_MIN = { text: 4.5, ui: 3 } as const;

export interface ContrastPair {
  fg: UiColorName;
  bg: UiColorName;
  role: keyof typeof CONTRAST_MIN;
  /** Gdzie para występuje (dla przeglądu i komunikatu testu). */
  where: string;
}

/**
 * Pary kolorów, które występują w interfejsie, sprawdzane w obu trybach. Nowe połączenie tekstu z tłem albo nowy
 * kolor obramowania elementu = wpis tutaj (inaczej przegląd ICK go nie widzi, a test go nie pilnuje).
 */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { fg: 'ink', bg: 'bg', role: 'text', where: 'tekst na tle ekranu' },
  { fg: 'ink', bg: 'surface', role: 'text', where: 'tekst w kartach, tabelach i arkuszach' },
  { fg: 'ink', bg: 'neutralTint', role: 'text', where: 'pola tylko do odczytu, szare pigułki' },
  { fg: 'ink', bg: 'accentTint', role: 'text', where: 'zaznaczony wiersz, ramka informacji' },
  { fg: 'ink', bg: 'warningTint', role: 'text', where: 'ramka ostrzeżenia' },
  { fg: 'ink', bg: 'dangerTint', role: 'text', where: 'ramka błędu' },
  { fg: 'muted', bg: 'bg', role: 'text', where: 'opisy i podpisy na tle ekranu' },
  { fg: 'muted', bg: 'surface', role: 'text', where: 'opisy, nagłówki kolumn' },
  { fg: 'muted', bg: 'neutralTint', role: 'text', where: 'pigułka „Offline” i inne szare pigułki' },
  { fg: 'muted', bg: 'accentTint', role: 'text', where: 'opis w zaznaczonym wierszu i w ramce informacji' },
  { fg: 'muted', bg: 'warningTint', role: 'text', where: 'opis w ramce ostrzeżenia' },
  { fg: 'muted', bg: 'dangerTint', role: 'text', where: 'opis w ramce błędu' },
  { fg: 'accentText', bg: 'bg', role: 'text', where: 'odnośniki, okruszki, „Zmień”' },
  { fg: 'accentText', bg: 'surface', role: 'text', where: 'odnośniki w kartach i tabelach, „Dodaj metodę płatności”' },
  { fg: 'accentText', bg: 'accentTint', role: 'text', where: 'aktywna pozycja menu, pigułki „Potwierdzona”' },
  { fg: 'onAccent', bg: 'accent', role: 'text', where: 'przyciski główne' },
  { fg: 'onAccent', bg: 'accentPressed', role: 'text', where: 'przycisk główny wciśnięty' },
  { fg: 'warning', bg: 'bg', role: 'text', where: 'ostrzeżenia na tle ekranu' },
  { fg: 'warning', bg: 'surface', role: 'text', where: 'niska bateria w tabelach i kartach' },
  { fg: 'warning', bg: 'warningTint', role: 'text', where: 'pigułki i ramki ostrzeżeń' },
  { fg: 'danger', bg: 'bg', role: 'text', where: 'błędy na tle ekranu' },
  { fg: 'danger', bg: 'surface', role: 'text', where: 'błędy pól, przyciski usuwania' },
  { fg: 'danger', bg: 'dangerTint', role: 'text', where: 'pigułki „Pilne”, „Nieudana”, ramki błędów' },
  { fg: 'lineStrong', bg: 'bg', role: 'ui', where: 'obramowanie pól i pól wyboru na tle ekranu' },
  { fg: 'lineStrong', bg: 'surface', role: 'ui', where: 'obramowanie pól i pól wyboru w kartach' },
  { fg: 'accentText', bg: 'bg', role: 'ui', where: 'obwódka fokusu, obramowanie wybranego elementu' },
  { fg: 'accentText', bg: 'surface', role: 'ui', where: 'obwódka fokusu, pole w fokusie, wskaźnik „Na żywo”' },
  { fg: 'danger', bg: 'surface', role: 'ui', where: 'obramowanie pola z błędem' },
];
