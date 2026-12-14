import { UI_COLORS } from '@hulajnogi/shared';

/**
 * Tokeny z design systemu (ADR 0007, ADR 0087, docs/projekt/tokens.json). Kolory interfejsu idą wprost z
 * `UI_COLORS` w `packages/shared` (tam test kontrastu par w obu trybach), tutaj są tylko kolory własne aplikacji.
 * `accent` to tło przycisków, `accentText` to tekst, ikony, obrysy i linie na mapie w kolorze akcji (w trybie
 * ciemnym jaśniejszy); `lineStrong` to obramowanie pól i pól wyboru, `line` to linie podziału.
 */
export const colors = {
  light: {
    ...UI_COLORS.light,
    /** Przycisk grafitowy (Zakończ, Anuluj rezerwację, Gotowe). */
    dark: '#16181D',
    onDark: '#FFFFFF',
    /** Drugi wiersz i tło przycisku na grafitowym pasku „Brak połączenia” (kontrast opisu 8,6:1). */
    onDarkMuted: '#B4B6BB',
    onDarkTint: 'rgba(255,255,255,0.12)',
    glass: 'rgba(246,246,243,0.84)',
    glassBorder: 'rgba(255,255,255,0.7)',
    scrim: 'rgba(22,24,29,0.32)',
    camera: '#1B1C20',
    /** Etykieta nieaktywnego przycisku na tle `line` (plansze moje-dane-przygotowanie, moje-dane-gotowe). */
    inkDisabled: '#A3A6AD',
  },
  dark: {
    ...UI_COLORS.dark,
    dark: '#F6F6F3',
    onDark: '#16181D',
    onDarkMuted: '#55585F',
    onDarkTint: 'rgba(22,24,29,0.08)',
    glass: 'rgba(31,34,41,0.80)',
    glassBorder: 'rgba(255,255,255,0.08)',
    scrim: 'rgba(0,0,0,0.5)',
    camera: '#1B1C20',
    inkDisabled: '#5C606A',
  },
} as const;

export type Theme = { [K in keyof (typeof colors)['light']]: string } & { scheme: 'light' | 'dark' };

export const radius = { field: 16, list: 20, card: 28, sheet: 32, pill: 999 } as const;
export const space = [0, 4, 8, 12, 16, 20, 24, 32] as const;
