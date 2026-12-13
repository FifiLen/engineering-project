/**
 * Automatyczny przegląd dostępności (iteracja 9, D7): axe-core w Chrome z systemu (playwright-core, bez pobierania
 * przeglądarki) na wszystkich trasach panelu, strony i wersji web aplikacji, w trybie jasnym i ciemnym.
 *
 * Wymaga działających: API (`API_URL`, domyślnie http://localhost:3005), panelu i strony (`WEB_URL`, 3009) i wersji
 * web aplikacji (`MOBILE_URL`, 8082) na tej samej bazie (`DATABASE_URL`). Sesje operatora (rola Administrator)
 * i klienta przeglądu powstają w bazie z prawdziwym tokenem odświeżającym, a na końcu są unieważniane.
 * Wynik: `docs/obrona/ick/axe/{rrrr-mm-dd}.json` i `podsumowanie.md`, zrzuty w `tools/a11y/.out/`.
 *
 * Użycie: `DATABASE_URL=… pnpm a11y:scan [--client panel|site|mobile] [--only /admin/flota] [--no-screens]`.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { type KeyboardProbe, type TargetProbe, keyboardProbe, targetProbe } from './probes.js';
import { type Client, discoverRoutes, resolvePath } from './routes.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const outDir = join(import.meta.dirname, '..', '.out');
const resultsDir = join(repoRoot, 'docs', 'obrona', 'ick', 'axe');
const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');
const axeVersion = (JSON.parse(readFileSync(require.resolve('axe-core/package.json'), 'utf8')) as { version: string })
  .version;

try {
  process.loadEnvFile(join(repoRoot, '.env'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const { values } = parseArgs({
  options: {
    client: { type: 'string', multiple: true },
    only: { type: 'string', multiple: true },
    'no-screens': { type: 'boolean', default: false },
  },
});

const API_URL = process.env.API_URL ?? 'http://localhost:3005';
const BASE: Record<Client, string> = {
  panel: process.env.WEB_URL ?? 'http://localhost:3009',
  site: process.env.WEB_URL ?? 'http://localhost:3009',
  mobile: process.env.MOBILE_URL ?? 'http://localhost:8082',
};
const VIEWPORT: Record<Client, { width: number; height: number }> = {
  panel: { width: 1440, height: 900 },
  site: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};
const SCHEMES = ['light', 'dark'] as const;
/** WCAG 2.0–2.2 na poziomach A i AA oraz dobre praktyki axe (te raportujemy osobno). */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'best-practice'];
const MARKER = 'a11y-scan';
const MOBILE_REFRESH_KEY = 'hulajnogi.refresh';
/** Nazwa ciasteczka z `packages/shared/src/auth.ts` (`STAFF_REFRESH_COOKIE`). */
const STAFF_COOKIE = 'hj_staff_refresh';

interface NodeResult {
  target: string;
  html: string;
  summary: string;
}
interface RuleResult {
  id: string;
  impact: string | null;
  wcag: string[];
  help: string;
  helpUrl: string;
  nodes: number;
  examples: NodeResult[];
}
interface PageResult {
  client: Client;
  pattern: string;
  file: string;
  scheme: (typeof SCHEMES)[number];
  url: string | null;
  finalPath: string | null;
  skipped?: string;
  error?: string;
  violations: RuleResult[];
  incomplete: RuleResult[];
  passes: number;
  /** Tylko w trybie jasnym: klawiatura w panelu i na stronie, cele dotykowe w aplikacji. */
  keyboard?: KeyboardProbe;
  targets?: TargetProbe;
  /** Naruszenia polityki CSP z konsoli przeglądarki (ADR 0079); tylko przy pierwszym wejściu na trasę. */
  csp?: string[];
}

interface AxeNode {
  target: unknown[];
  html: string;
  failureSummary?: string;
}
interface AxeRule {
  id: string;
  impact?: string | null;
  tags: string[];
  help: string;
  helpUrl: string;
  nodes: AxeNode[];
}
interface AxeResults {
  violations: AxeRule[];
  incomplete: AxeRule[];
  passes: AxeRule[];
}

/** Token jak `generateToken`/`hashToken` z `packages/db/src/tokens.ts` (256 bitów, w bazie SHA-256). */
function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: createHash('sha256').update(token).digest('hex') };
}

function databaseUrl(): string {
  if (process.env.NODE_ENV === 'production') throw new Error('Przegląd nie działa przy NODE_ENV=production.');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Brak DATABASE_URL bazy, na której działa API przeglądu.');
  return url;
}

function git(args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function summarize(rules: AxeRule[]): RuleResult[] {
  return rules.map((rule) => ({
    id: rule.id,
    impact: rule.impact ?? null,
    wcag: rule.tags.filter((t) => /^wcag\d/.test(t) || t === 'best-practice'),
    help: rule.help,
    helpUrl: rule.helpUrl,
    nodes: rule.nodes.length,
    examples: rule.nodes.slice(0, 5).map((n) => ({
      target: n.target.map(String).join(' '),
      html: n.html.slice(0, 240),
      summary: (n.failureSummary ?? '').slice(0, 400),
    })),
  }));
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(800);
}

async function scan(page: Page): Promise<AxeResults> {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async (tags) => {
    const page = globalThis as unknown as {
      axe: { run: (ctx: unknown, opts: unknown) => Promise<unknown> };
      document: unknown;
    };
    return (await page.axe.run(page.document, {
      runOnly: { type: 'tag', values: tags },
      resultTypes: ['violations', 'incomplete'],
    })) as AxeResults;
  }, TAGS);
}

async function main(): Promise<void> {
  const pool = new pg.Pool({ connectionString: databaseUrl() });
  const clients = (values.client as Client[] | undefined) ?? ['panel', 'site', 'mobile'];
  const routes = discoverRoutes(repoRoot).filter(
    (r) => clients.includes(r.client) && (!values.only || values.only.some((o) => r.pattern.startsWith(o))),
  );

  const customer = await pool.query<{ id: string }>(
    `SELECT u.id FROM users u
      WHERE u.status = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM rentals o WHERE o.user_id = u.id AND o.state NOT IN ('ENDED', 'EXPIRED', 'UNLOCK_FAILED'))
        AND EXISTS (SELECT 1 FROM tickets t WHERE t.reported_by = u.id)
      ORDER BY (SELECT count(*) FROM rentals r WHERE r.user_id = u.id) DESC, u.id LIMIT 1`,
  );
  const staff = await pool.query<{ id: string }>(
    `SELECT s.id FROM staff s JOIN staff_roles sr ON sr.staff_id = s.id JOIN roles r ON r.id = sr.role_id
      WHERE s.active AND r.name = 'Administrator' ORDER BY s.created_at LIMIT 1`,
  );
  const customerId = customer.rows[0]?.id;
  const staffId = staff.rows[0]?.id;
  if (!customerId) throw new Error('Brak klienta z przejazdami i zgłoszeniem bez otwartego przejazdu.');
  if (!staffId) throw new Error('Brak aktywnego operatora z rolą Administrator.');

  const staffToken = newToken();
  const customerToken = newToken();
  const families: { staff?: string; customer?: string } = {};
  families.staff = (
    await pool.query<{ family_id: string }>(
      `INSERT INTO staff_sessions (staff_id, refresh_token_hash, user_agent, expires_at)
       VALUES ($1, $2, $3, now() + interval '1 day') RETURNING family_id`,
      [staffId, staffToken.hash, MARKER],
    )
  ).rows[0]!.family_id;
  families.customer = (
    await pool.query<{ family_id: string }>(
      `INSERT INTO sessions (user_id, refresh_token_hash, device_name, expires_at)
       VALUES ($1, $2, $3, now() + interval '1 day') RETURNING family_id`,
      [customerId, customerToken.hash, MARKER],
    )
  ).rows[0]!.family_id;

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const chrome = browser.version();
  const results: PageResult[] = [];
  const contexts = new Map<string, BrowserContext>();
  try {
    const context = async (client: Client, auth: boolean): Promise<BrowserContext> => {
      const key = `${client}:${auth}`;
      const existing = contexts.get(key);
      if (existing) return existing;
      const ctx = await browser.newContext({
        viewport: VIEWPORT[client],
        deviceScaleFactor: 1,
        locale: 'pl-PL',
        timezoneId: 'Europe/Warsaw',
        isMobile: client === 'mobile',
        hasTouch: client === 'mobile',
        // Rynek w Rybniku, jak `xcrun simctl location` w development build.
        geolocation: { latitude: 50.09554, longitude: 18.54203 },
        permissions: client === 'mobile' ? ['geolocation'] : [],
      });
      if (auth && client === 'panel') {
        await ctx.addCookies([
          {
            name: STAFF_COOKIE,
            value: staffToken.token,
            domain: new URL(API_URL).hostname,
            path: '/admin/auth',
            httpOnly: true,
            sameSite: 'Strict',
          },
        ]);
      }
      if (auth && client === 'mobile') {
        // Tylko gdy pusto: aplikacja obraca token przy odświeżeniu, a ponowne użycie starego unieważnia rodzinę sesji.
        await ctx.addInitScript(
          ([k, v]) => {
            if (!localStorage.getItem(k)) localStorage.setItem(k, v);
          },
          [MOBILE_REFRESH_KEY, customerToken.token] as const,
        );
      }
      contexts.set(key, ctx);
      return ctx;
    };

    mkdirSync(outDir, { recursive: true });
    for (const route of routes) {
      const path = await resolvePath(pool, route, customerId);
      const base: Omit<PageResult, 'scheme'> = {
        client: route.client,
        pattern: route.pattern,
        file: route.file,
        url: path ? BASE[route.client] + path : null,
        finalPath: null,
        violations: [],
        incomplete: [],
        passes: 0,
      };
      if (!path) {
        for (const scheme of SCHEMES) results.push({ ...base, scheme, skipped: 'brak rekordu w bazie' });
        console.log(`pominięta ${route.client} ${route.pattern}: brak rekordu`);
        continue;
      }
      const page = await (await context(route.client, route.auth)).newPage();
      // Naruszenie CSP (ADR 0079) przeglądarka zgłasza w konsoli; zbieramy je dla każdej trasy.
      const csp: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) csp.push(message.text());
      });
      try {
        // Jedno wejście na trasę, tryb zmieniany na żywo: panel i aplikacja reagują na `prefers-color-scheme`
        // bez przeładowania, a kolejne przeładowanie mogłoby przerwać obrót tokenu odświeżającego aplikacji.
        for (const [index, scheme] of SCHEMES.entries()) {
          await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
          if (index === 0) {
            if (route.client === 'mobile' && route.auth) {
              // Ekrany z `<Redirect href="/witaj">` oceniają sesję, zanim aplikacja ją odtworzy, więc wejście wprost
              // z adresu kończy się na `/witaj` (ustalenie w zestawieniu ICK). Start od `/`, który czeka na sesję,
              // a potem nawigacja w aplikacji przez historię przeglądarki, jak po dotknięciu odnośnika.
              await page.goto(`${BASE.mobile}/`, { waitUntil: 'load', timeout: 30_000 });
              // Ekran startowy czasem zostaje na `/` dłużej (np. po pozwoleniu na położenie); wtedy i tak przechodzimy dalej.
              await page.waitForURL((url) => url.pathname !== '/', { timeout: 20_000 }).catch(() => undefined);
              await settle(page);
              await page.evaluate((target) => {
                const w = globalThis as unknown as {
                  history: { pushState: (s: unknown, t: string, u: string) => void; state: unknown };
                  dispatchEvent: (e: unknown) => void;
                  PopStateEvent: new (type: string, init: unknown) => unknown;
                };
                w.history.pushState({}, '', target);
                w.dispatchEvent(new w.PopStateEvent('popstate', { state: w.history.state }));
              }, path);
            } else {
              await page.goto(base.url!, { waitUntil: 'load', timeout: 30_000 });
            }
            await settle(page);
          } else {
            await page.waitForTimeout(600);
          }
          const finalUrl = new URL(page.url());
          const axe = await scan(page);
          const result: PageResult = {
            ...base,
            scheme,
            finalPath: finalUrl.pathname + finalUrl.search,
            violations: summarize(axe.violations),
            incomplete: summarize(axe.incomplete),
            passes: axe.passes.length,
          };
          results.push(result);
          if (!values['no-screens']) {
            const name = `${route.client}${route.pattern.replace(/[^a-z0-9]+/gi, '_')}-${scheme}.png`;
            await page.screenshot({ path: join(outDir, name), fullPage: route.client !== 'mobile' });
          }
          if (index === 0) {
            if (route.client === 'mobile') result.targets = await targetProbe(page);
            else result.keyboard = await keyboardProbe(page);
            if (csp.length > 0) {
              result.csp = [...new Set(csp)];
              console.log(`CSP ${route.client} ${route.pattern}: ${result.csp.join(' | ')}`);
            }
          }
          const count = result.violations.reduce((s, v) => s + v.nodes, 0);
          console.log(
            `${route.client} ${route.pattern} [${scheme}] → ${result.finalPath}: ${result.violations.length} reguł, ${count} elementów`,
          );
        }
      } catch (error) {
        for (const scheme of SCHEMES)
          if (!results.some((r) => r.pattern === route.pattern && r.client === route.client && r.scheme === scheme))
            results.push({ ...base, scheme, error: (error as Error).message.slice(0, 300) });
        console.log(`błąd ${route.client} ${route.pattern}: ${(error as Error).message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
    await pool.query(`UPDATE staff_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL`, [
      families.staff,
    ]);
    await pool.query(`UPDATE sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL`, [
      families.customer,
    ]);
    await pool.end();
  }

  const date = new Date().toISOString().slice(0, 10);
  mkdirSync(resultsDir, { recursive: true });
  const report = {
    createdAt: new Date().toISOString(),
    commit: git(['rev-parse', '--short', 'HEAD']),
    dirty: git(['status', '--porcelain']) !== '',
    axe: axeVersion,
    chrome,
    tags: TAGS,
    viewports: VIEWPORT,
    urls: { api: API_URL, ...BASE },
    pages: results,
  };
  const suffix = values.client || values.only ? '-czesciowy' : '';
  writeFileSync(join(resultsDir, `${date}${suffix}.json`), `${JSON.stringify(report, null, 2)}\n`);
  if (!suffix) writeFileSync(join(resultsDir, 'podsumowanie.md'), summaryMarkdown(report));
  console.log(`\nWynik: docs/obrona/ick/axe/${date}${suffix}.json`);
}

function summaryMarkdown(report: {
  createdAt: string;
  commit: string;
  dirty: boolean;
  axe: string;
  chrome: string;
  pages: PageResult[];
}): string {
  const scanned = report.pages.filter((p) => !p.skipped && !p.error);
  const byRule = new Map<string, { rule: RuleResult; pages: Set<string>; nodes: number; schemes: Set<string> }>();
  for (const page of scanned) {
    for (const v of page.violations) {
      const entry = byRule.get(v.id) ?? { rule: v, pages: new Set(), nodes: 0, schemes: new Set() };
      entry.pages.add(`${page.client} ${page.pattern}`);
      entry.nodes += v.nodes;
      entry.schemes.add(page.scheme);
      byRule.set(v.id, entry);
    }
  }
  const lines = [
    '# Przegląd dostępności axe-core: podsumowanie',
    '',
    `Wygenerowane przez \`pnpm a11y:scan\` (${report.createdAt.slice(0, 16).replace('T', ' ')} UTC), commit \`${report.commit}\`${report.dirty ? ' ze zmianami w katalogu roboczym' : ''}, axe-core ${report.axe}, Chrome ${report.chrome}. Szczegóły i przykłady elementów w pliku JSON obok; opis i ocena w [zestawieniu ICK](../../ick.md).`,
    '',
    '## Trasy',
    '',
    '| Klient | Tryb | Sprawdzone | Pominięte | Błąd | Bez naruszeń |',
    '|---|---|---|---|---|---|',
  ];
  for (const client of ['panel', 'site', 'mobile'] as Client[]) {
    for (const scheme of SCHEMES) {
      const pages = report.pages.filter((p) => p.client === client && p.scheme === scheme);
      const ok = pages.filter((p) => !p.skipped && !p.error);
      lines.push(
        `| ${client} | ${scheme} | ${ok.length} | ${pages.filter((p) => p.skipped).length} | ${pages.filter((p) => p.error).length} | ${ok.filter((p) => p.violations.length === 0).length} |`,
      );
    }
  }
  lines.push(
    '',
    '## Naruszenia według reguły',
    '',
    '| Reguła | Wpływ | Kryteria | Trasy | Elementy | Tryby |',
    '|---|---|---|---|---|---|',
  );
  const order = ['critical', 'serious', 'moderate', 'minor'];
  for (const { rule, pages, nodes, schemes } of [...byRule.values()].sort(
    (a, b) => order.indexOf(a.rule.impact ?? 'minor') - order.indexOf(b.rule.impact ?? 'minor') || b.nodes - a.nodes,
  )) {
    lines.push(
      `| [\`${rule.id}\`](${rule.helpUrl}) | ${rule.impact ?? ''} | ${rule.wcag.join(', ')} | ${pages.size} | ${nodes} | ${[...schemes].join(', ')} |`,
    );
  }
  lines.push('', '## Trasy z naruszeniami', '', '| Klient | Trasa | Tryb | Reguły (elementy) |', '|---|---|---|---|');
  for (const page of scanned.filter((p) => p.violations.length)) {
    lines.push(
      `| ${page.client} | \`${page.pattern}\` | ${page.scheme} | ${page.violations.map((v) => `\`${v.id}\` (${v.nodes})`).join(', ')} |`,
    );
  }
  const keyboard = scanned.filter((p) => p.keyboard);
  if (keyboard.length) {
    lines.push(
      '',
      '## Klawiatura (panel i strona, tryb jasny)',
      '',
      `Przejście klawiszem Tab, najwyżej 80 przystanków na trasę. Trasy: ${keyboard.length}; pierwszy przystanek to odnośnik do treści: ${keyboard.filter((p) => /treści|tresci|skip/i.test(p.keyboard!.first ?? '')).length}.`,
      '',
      '| Klient | Trasa | Przystanki | Bez widocznego fokusu | Bez nazwy | Pierwszy przystanek |',
      '|---|---|---|---|---|---|',
    );
    for (const p of keyboard) {
      const k = p.keyboard!;
      const sample = (list: { selector: string }[]): string =>
        list.length
          ? `${list.length}: ${list
              .slice(0, 3)
              .map((s) => `\`${s.selector.replace(/\|/g, '/')}\``)
              .join(', ')}`
          : '0';
      lines.push(
        `| ${p.client} | \`${p.pattern}\` | ${k.stops}${k.cycled ? '' : '+'} | ${sample(k.withoutIndicator)} | ${sample(k.withoutName)} | ${(k.first ?? '').replace(/\|/g, '/')} |`,
      );
    }
  }
  const targets = scanned.filter((p) => p.targets);
  if (targets.length) {
    lines.push(
      '',
      '## Cele dotykowe (aplikacja w wersji web, 390 × 844, tryb jasny)',
      '',
      'Rozmiar widocznego elementu: wersja web pomija `hitSlop`, więc na telefonie cel może być większy.',
      '',
      '| Trasa | Elementy | Poniżej 44 px | Poniżej 24 px | Przykłady |',
      '|---|---|---|---|---|',
    );
    for (const p of targets) {
      const t = p.targets!;
      lines.push(
        `| \`${p.pattern}\` | ${t.interactive} | ${t.below44.length} | ${t.below24} | ${t.below44
          .slice(0, 3)
          .map((x) => `${x.name.replace(/\|/g, '/') || x.selector} (${x.width}×${x.height})`)
          .join('; ')} |`,
      );
    }
  }
  const other = report.pages.filter((p) => p.skipped || p.error);
  if (other.length) {
    lines.push('', '## Pominięte i błędy', '', '| Klient | Trasa | Tryb | Powód |', '|---|---|---|---|');
    for (const p of other) lines.push(`| ${p.client} | \`${p.pattern}\` | ${p.scheme} | ${p.skipped ?? p.error} |`);
  }
  return `${lines.join('\n')}\n`;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
