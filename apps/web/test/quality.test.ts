/**
 * Testy jakości interfejsu z iteracji 9 (ADR 0087, grupy 14 i 15):
 * - U6: każdy kod błędu z core, repozytoriów i filtra API ma tłumaczenie `error.*` w panelu, a kody punktów klienta
 *   także w aplikacji (bez tego klient widzi „Operacja się nie powiodła (KOD)”);
 * - U23: każda wartość wyliczenia z definicji zasobów panelu ma etykietę (bez tego lista pokazuje wartość z bazy);
 * - U7: każda trasa panelu ma własny tytuł karty (`metadata.title`).
 * Grupa 15: w aplikacji stany ról przez `aria-*` i nazwa każdego wskaźnika ładowania (U12) oraz logika paska
 * „Brak połączenia” (U15).
 * Kody zbiera skan źródeł (`new DomainError('KOD'`, reguły bazy w `errors.ts`, kody filtra API), więc nowy kod bez
 * tłumaczenia zatrzymuje CI.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADMIN_RESOURCES, type FieldDefinition } from '@hulajnogi/shared';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const web = JSON.parse(read('apps/web/messages/pl.json')) as Record<string, unknown>;
const mobile = JSON.parse(read('apps/mobile/src/i18n/pl.json')) as Record<string, unknown>;

function has(messages: Record<string, unknown>, key: string): boolean {
  let node: unknown = messages;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null || !(part in node)) return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string';
}

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) out.push(...sources(path));
    else if (name.endsWith('.ts') && !name.endsWith('.test.ts')) out.push(path);
  }
  return out;
}

/** Kody z `new DomainError(...)`: literały w argumencie kodu (także w wyrażeniu warunkowym), bez porównań. */
function domainCodes(files: string[]): Map<string, string> {
  const codes = new Map<string, string>();
  for (const file of files) {
    for (const match of read(file).matchAll(/new DomainError\(([^;]*?)\)(?=[;,\s)])/g)) {
      const argument = match[1]!.split('{')[0]!.replace(/[=!]==\s*'[A-Z0-9_]+'/g, '');
      for (const [, code] of argument.matchAll(/'([A-Z][A-Z0-9_]{2,})'/g))
        if (!codes.has(code!)) codes.set(code!, file);
    }
  }
  return codes;
}

function allCodes(): Map<string, string> {
  const codes = domainCodes([
    ...sources('packages/core/src'),
    ...sources('packages/db/src'),
    ...sources('apps/api/src'),
  ]);
  const errors = read('packages/db/src/repositories/errors.ts');
  for (const [, code] of errors.matchAll(/^ {2}'([A-Z][A-Z0-9_]+)',$/gm)) codes.set(code!, 'reguła bazy');
  for (const [, code] of errors.matchAll(/code: '([A-Z][A-Z0-9_]+)'/g)) codes.set(code!, 'unikalność w bazie');
  const filter = read('apps/api/src/common/http-exception.filter.ts');
  for (const [, code] of filter.matchAll(/^ {2}([A-Z][A-Z0-9_]+): HttpStatus/gm)) codes.set(code!, 'filtr API');
  for (const [, code] of filter.matchAll(/'([A-Z][A-Z_]{3,})'/g)) codes.set(code!, 'filtr API');
  for (const code of ['VALIDATION_ERROR', 'RATE_LIMITED', 'INTERNAL_ERROR']) codes.set(code, 'API');
  return codes;
}

/** Raporty mają własne teksty błędów w `reports.errors.*` (ADR 0071, `reportErrorMessage`). */
const panelKey = (code: string) => [`error.${code}`, `reports.errors.${code}`];

/** Moduły, z których pochodzą błędy punktów klienta (aplikacja, ADR 0035). */
const CUSTOMER_SOURCES = [
  'packages/core/src/accounts',
  'packages/core/src/rentals',
  'packages/core/src/payments',
  'packages/core/src/tickets',
  'packages/core/src/files',
  'packages/core/src/data-export',
  'apps/api/src/rentals',
  'apps/api/src/payments',
  'apps/api/src/files',
  'apps/api/src/data-export',
  'apps/api/src/geo',
];

/**
 * Kody z tych modułów, których punkty klienta nie zwracają: logowanie operatora, działania panelu na koncie klienta,
 * dokumentach, zwrotach, cenniku, zgłoszeniach i odholowaniu, webhook operatora płatności.
 */
const STAFF_ONLY = new Set([
  'ACCOUNT_LOCKED',
  'INVALID_CREDENTIALS',
  'TOTP_INVALID',
  'INVITATION_EXPIRED',
  'INVITATION_INVALID',
  'STAFF_ALREADY_ACTIVATED',
  'STAFF_INACTIVE',
  'WEAK_PASSWORD',
  'ALREADY_BLOCKED',
  'NOT_BLOCKED',
  'CONSENT_NOT_REVOCABLE',
  'DOCUMENT_VERSION_LOCKED',
  'DRAFT_EXISTS',
  'NOTHING_TO_PAY_OUT',
  'REFUND_EXCEEDS_PAYMENT',
  'RENTAL_NOT_REFUNDABLE',
  'TARIFF_ALREADY_SCHEDULED',
  'TARIFF_INVALID',
  'INVALID_TICKET_TRANSITION',
  'TICKET_HAS_OPEN_TASKS',
  'TICKET_REPLY_NOT_ALLOWED',
  'TICKET_REPLY_REQUIRED',
  'TICKET_RESOLVED',
  'TOWING_FEE_NOT_APPLICABLE',
  'WEBHOOK_SIGNATURE_INVALID',
]);

describe('tłumaczenia kodów błędów (ICK U6)', () => {
  const codes = allCodes();

  it('skan znajduje kody z core, bazy i filtra API', () => {
    expect(codes.size).toBeGreaterThan(150);
    for (const code of ['SCOOTER_HAS_OPEN_RENTAL', 'WALLET_BALANCE_NOT_ZERO', 'TOTP_INVALID', 'BAD_REQUEST']) {
      expect(codes.has(code), code).toBe(true);
    }
  });

  it('panel tłumaczy każdy kod', () => {
    const missing = [...codes.keys()].filter((code) => !panelKey(code).some((key) => has(web, key)));
    expect(missing).toEqual([]);
  });

  it('aplikacja tłumaczy kody punktów klienta i ogólne kody HTTP', () => {
    const customer = new Set(domainCodes(CUSTOMER_SOURCES.flatMap(sources)).keys());
    for (const file of ['apps/api/src/auth/customer-auth.service.ts', 'apps/api/src/operations/tickets.service.ts']) {
      for (const code of domainCodes([file]).keys()) customer.add(code);
    }
    for (const code of [
      'BAD_REQUEST',
      'UNAUTHORIZED',
      'FORBIDDEN',
      'NOT_FOUND',
      'CONFLICT',
      'RATE_LIMITED',
      'INTERNAL_ERROR',
      'VALIDATION_ERROR',
      'UNAUTHENTICATED',
      'SESSION_REVOKED',
    ]) {
      customer.add(code);
    }
    const missing = [...customer].filter((code) => !STAFF_ONLY.has(code) && !has(mobile, `error.${code}`));
    expect(missing).toEqual([]);
    // Wyjątki muszą być prawdziwymi kodami: literówka nie może ukryć braku tłumaczenia.
    expect([...STAFF_ONLY].filter((code) => !codes.has(code))).toEqual([]);
  });
});

describe('etykiety wartości wyliczeń w panelu (ICK U23)', () => {
  it('każda wartość pola z `values` ma etykietę zasobu albo wspólną (jak `valueLabel`), poza identyfikatorami', () => {
    const missing: string[] = [];
    for (const resource of ADMIN_RESOURCES) {
      for (const [field, definition] of Object.entries(resource.fields as Record<string, FieldDefinition>)) {
        for (const value of definition.values ?? []) {
          // Identyfikatory techniczne (klucz sekcji `web.hero`, typ MIME `image/png`) panel pokazuje jak kod.
          if (/[./]/.test(value)) continue;
          const keys = [`resource.${resource.name}.values.${field}.${value}`, `${field}.${value}`];
          if (!keys.some((key) => has(web, key))) missing.push(`${resource.name}.${field}.${value}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('tytuły tras panelu (ICK U7)', () => {
  const pages: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(join(root, dir))) {
      const path = join(dir, name);
      if (statSync(join(root, path)).isDirectory()) walk(path);
      else if (name === 'page.tsx') pages.push(path);
    }
  };
  walk('apps/web/app/admin');

  it('każda strona panelu ma `metadata` z tytułem z pliku tłumaczeń', () => {
    expect(pages.length).toBeGreaterThan(70);
    const titles = new Map<string, string>();
    for (const page of pages) {
      const match = /export const metadata: Metadata = \{ title: t\('(meta\.adminPages\.[a-z_]+)'\) \}/.exec(
        read(page),
      );
      expect(match, relative(root, page)).not.toBeNull();
      expect(has(web, match![1]!), match![1]).toBe(true);
      titles.set(match![1]!, page);
    }
    // Różne trasy, różne klucze: tytuł odróżnia kartę od innych kart panelu.
    expect(titles.size).toBe(pages.length);
  });
});

describe('tytuły ekranów wersji web aplikacji (ICK U7)', () => {
  it('każdy ekran Expo Router ma `screenTitles.<segmenty>` (klucz jak w `useDocumentTitle`)', () => {
    const keys: string[] = [];
    const walk = (dir: string, segments: string[]) => {
      for (const name of readdirSync(join(root, dir))) {
        const path = join(dir, name);
        if (statSync(join(root, path)).isDirectory()) walk(path, [...segments, name]);
        else if (name.endsWith('.tsx') && !name.startsWith('_') && !name.startsWith('+')) {
          const route = name === 'index.tsx' ? segments : [...segments, name.slice(0, -4)];
          keys.push(route.map((s) => s.replace(/[[\]]/g, '').replace(/-/g, '_')).join('_') || 'index');
        }
      }
    };
    walk('apps/mobile/src/app', []);
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.filter((key) => !has(mobile, `screenTitles.${key}`))).toEqual([]);
  });
});

/** Pliki `.tsx` aplikacji (grupa 15). */
function mobileComponents(dir = 'apps/mobile/src'): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) out.push(...mobileComponents(path));
    else if (name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

describe('role i nazwy w aplikacji (ICK U12, grupa 15)', () => {
  const files = mobileComponents().map((path) => ({ path, text: read(path) }));

  it('stany ról przez `aria-*`, bo react-native-web 0.21 pomija `accessibilityState`', () => {
    const offenders = files.filter((f) => f.text.includes('accessibilityState=')).map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it('każdy wskaźnik ładowania ma nazwę (axe `aria-progressbar-name`)', () => {
    const offenders: string[] = [];
    for (const { path, text } of files) {
      for (const match of text.matchAll(/<ActivityIndicator\b[^>]*?\/>/gs)) {
        if (!match[0].includes('accessibilityLabel=')) offenders.push(`${path}: ${match[0].slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('liczba mnoga w aplikacji natywnej (przegląd dużego tekstu, 15 grudnia)', () => {
  it('teksty `{…, plural, …}` mają polyfill `Intl.PluralRules` przed tłumaczem (Hermes na iOS go nie ma)', () => {
    const catalog = read('apps/mobile/src/i18n/pl.json');
    const entry = read('apps/mobile/src/i18n/index.ts');
    expect(catalog).toMatch(/\{\w+, plural,/);
    const polyfill = entry.indexOf("import '@formatjs/intl-pluralrules/polyfill.js'");
    const localeData = entry.indexOf("import '@formatjs/intl-pluralrules/locale-data/pl.js'");
    const translator = entry.indexOf('createTranslator(');
    expect(polyfill).toBeGreaterThanOrEqual(0);
    expect(localeData).toBeGreaterThan(polyfill);
    expect(translator).toBeGreaterThan(localeData);
  });
});

describe('stan połączenia aplikacji (ICK U15, grupa 15)', () => {
  it('nieudane żądanie albo zerwane gniazdo włącza pasek, odpowiedź go wyłącza i odświeża ekrany', async () => {
    const connection = await import('../../mobile/src/lib/connection');
    let retries = 0;
    const stop = connection.onConnectionRetry(() => retries++);

    connection.reportResponse();
    const okAt = connection.getConnection().lastOkAt;
    expect(connection.getConnection().offline).toBe(false);
    expect(okAt).not.toBeNull();

    connection.reportNetworkError();
    expect(connection.getConnection()).toEqual({ offline: true, lastOkAt: okAt });
    connection.reportResponse();
    expect(connection.getConnection().offline).toBe(false);
    expect(retries).toBe(1);

    // Gniazdo zerwane przez sieć: odpowiedź REST nie gasi paska, dopóki gniazdo się nie połączy.
    connection.reportSocket(false);
    connection.reportResponse();
    expect(connection.getConnection().offline).toBe(true);
    connection.reportSocket(true);
    expect(connection.getConnection().offline).toBe(false);
    expect(retries).toBe(2);

    // „Ponów” odświeża ekrany niezależnie od stanu.
    connection.retryConnection();
    expect(retries).toBe(3);
    stop();
  });
});
