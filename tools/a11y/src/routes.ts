/**
 * Trasy do przeglądu dostępności (iteracja 9, D7): zbierane z plików tras Next.js (`apps/web/app`) i Expo Router
 * (`apps/mobile/src/app`), więc nowy ekran trafia do przeglądu bez zmiany listy. Parametry dynamiczne (`[id]`,
 * `[slug]`…) wypełnia pierwszy pasujący rekord z bazy, a dla aplikacji rekord klienta przeglądu.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type pg from 'pg';

export type Client = 'panel' | 'site' | 'mobile';

export interface Route {
  client: Client;
  /** Wzorzec trasy, np. `/admin/flota/[id]`. */
  pattern: string;
  /** Plik trasy względem katalogu głównego repozytorium. */
  file: string;
  /** Trasa wymaga sesji (panel: operator, aplikacja: klient). */
  auth: boolean;
}

function walk(dir: string, accept: (name: string) => boolean): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path, accept));
    else if (accept(name)) out.push(path);
  }
  return out;
}

/** Segmenty `(grupa)` nie są częścią adresu; `index` to katalog nadrzędny. */
function toPattern(segments: string[]): string {
  const visible = segments.filter((s) => !(s.startsWith('(') && s.endsWith(')')) && s !== 'index');
  return `/${visible.join('/')}`;
}

const PANEL_PUBLIC = new Set(['/admin/logowanie', '/admin/aktywacja']);
/** Ekrany wejścia aplikacji: przegląd bez sesji (z sesją aplikacja przenosi na mapę). */
const MOBILE_PUBLIC = new Set(['/', '/witaj', '/telefon', '/kod']);

export function discoverRoutes(repoRoot: string): Route[] {
  const routes: Route[] = [];
  const webRoot = join(repoRoot, 'apps', 'web', 'app');
  for (const file of walk(webRoot, (n) => n === 'page.tsx')) {
    const segments = relative(webRoot, file).split(sep).slice(0, -1);
    const pattern = toPattern(segments);
    const admin = pattern === '/admin' || pattern.startsWith('/admin/');
    routes.push({
      client: admin ? 'panel' : 'site',
      pattern,
      file: relative(repoRoot, file),
      auth: admin && !PANEL_PUBLIC.has(pattern),
    });
  }
  const mobileRoot = join(repoRoot, 'apps', 'mobile', 'src', 'app');
  for (const file of walk(mobileRoot, (n) => n.endsWith('.tsx') && !n.startsWith('_') && !n.startsWith('+'))) {
    const segments = relative(mobileRoot, file)
      .replace(/\.tsx$/, '')
      .split(sep);
    const pattern = toPattern(segments);
    routes.push({ client: 'mobile', pattern, file: relative(repoRoot, file), auth: !MOBILE_PUBLIC.has(pattern) });
  }
  return routes.sort((a, b) => a.client.localeCompare(b.client) || a.pattern.localeCompare(b.pattern));
}

/** Zapytanie o wartość parametru: `$1` to identyfikator klienta przeglądu. */
const PARAMS: Record<string, string> = {
  'panel:/admin/czesci/[id]': 'SELECT id FROM spare_parts ORDER BY created_at DESC LIMIT 1',
  'panel:/admin/dziennik/[id]': 'SELECT id FROM audit_log ORDER BY created_at DESC LIMIT 1',
  'panel:/admin/flota/[id]': 'SELECT id FROM scooters ORDER BY number LIMIT 1',
  'panel:/admin/klienci/[id]': 'SELECT $1::uuid AS id',
  'panel:/admin/klienci/[id]/portfel': 'SELECT $1::uuid AS id',
  'panel:/admin/modele/[id]': 'SELECT id FROM scooter_models ORDER BY created_at LIMIT 1',
  'panel:/admin/operatorzy/[id]': 'SELECT id FROM staff ORDER BY created_at LIMIT 1',
  'panel:/admin/platnosci/[id]': 'SELECT id FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
  'panel:/admin/platnosci/paragony/[id]': 'SELECT id FROM receipts WHERE user_id = $1 ORDER BY issued_at DESC LIMIT 1',
  'panel:/admin/przejazdy/[id]':
    "SELECT id FROM rentals WHERE user_id = $1 AND state = 'ENDED' ORDER BY created_at DESC LIMIT 1",
  'panel:/admin/raporty/[kod]':
    'SELECT code AS id FROM report_definitions WHERE active ORDER BY sort_order, code LIMIT 1',
  'panel:/admin/raporty/definicje/[kod]': 'SELECT code AS id FROM report_definitions ORDER BY sort_order, code LIMIT 1',
  'panel:/admin/role/[id]': "SELECT id FROM roles ORDER BY name = 'Administrator' DESC, name LIMIT 1",
  'panel:/admin/tresci/bloki/[key]': 'SELECT key AS id FROM content_blocks ORDER BY key LIMIT 1',
  'panel:/admin/tresci/wersje/[id]': 'SELECT id FROM content_page_versions ORDER BY created_at DESC LIMIT 1',
  'panel:/admin/wydruki/szablony/[id]': 'SELECT id FROM document_templates ORDER BY created_at LIMIT 1',
  'panel:/admin/zadania/[id]': 'SELECT id FROM service_tasks ORDER BY created_at DESC LIMIT 1',
  'panel:/admin/zgloszenia/[id]': 'SELECT id FROM tickets ORDER BY created_at DESC LIMIT 1',
  'site:/[slug]': 'SELECT slug AS id FROM content_pages ORDER BY slug LIMIT 1',
  'site:/[slug]/wersja/[n]':
    'SELECT p.slug AS id, v.version_no::text AS n FROM content_pages p JOIN content_page_versions v ON v.page_id = p.id ORDER BY p.slug, v.version_no LIMIT 1',
  'site:/aktualnosci/[slug]': "SELECT slug AS id FROM news WHERE status = 'PUBLISHED' ORDER BY created_at DESC LIMIT 1",
  'site:/h/[number]': "SELECT number::text AS id FROM scooters WHERE status = 'AVAILABLE' ORDER BY number LIMIT 1",
  'mobile:/dokument/[slug]': 'SELECT slug AS id FROM content_pages ORDER BY slug LIMIT 1',
  'mobile:/hulajnoga/[number]':
    "SELECT number::text AS id FROM scooters WHERE status = 'AVAILABLE' ORDER BY number LIMIT 1",
  'mobile:/paragon/[id]': 'SELECT id FROM receipts WHERE user_id = $1 ORDER BY issued_at DESC LIMIT 1',
  'mobile:/platnosc/[id]': 'SELECT id FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
  'mobile:/podsumowanie/[id]':
    "SELECT id FROM rentals WHERE user_id = $1 AND state = 'ENDED' ORDER BY created_at DESC LIMIT 1",
  'mobile:/zaleglosc/[id]':
    "SELECT id FROM rentals WHERE user_id = $1 AND state = 'ENDED' ORDER BY created_at DESC LIMIT 1",
  'mobile:/zdjecie/[id]':
    "SELECT id FROM rentals WHERE user_id = $1 AND state = 'ENDED' ORDER BY created_at DESC LIMIT 1",
  'mobile:/zgloszenie/[id]': 'SELECT id FROM tickets WHERE reported_by = $1 ORDER BY created_at DESC LIMIT 1',
};

/**
 * Adres trasy z parametrami z bazy albo `null`, gdy w bazie nie ma pasującego rekordu (trasa pominięta z opisem).
 */
export async function resolvePath(pool: pg.Pool, route: Route, customerId: string): Promise<string | null> {
  if (!route.pattern.includes('[')) return route.pattern;
  const sql = PARAMS[`${route.client}:${route.pattern}`];
  if (!sql)
    throw new Error(`Brak zapytania o parametry trasy ${route.client}:${route.pattern} (tools/a11y/src/routes.ts).`);
  const result = await pool.query<Record<string, string>>(sql, sql.includes('$1') ? [customerId] : []);
  const row = result.rows[0];
  if (!row) return null;
  const values = Object.values(row);
  let index = 0;
  return route.pattern.replace(/\[[^\]]+\]/g, () => encodeURIComponent(values[index++] ?? ''));
}
