/**
 * Q6 (wydajność REST): 50 połączeń autocannon przez 3 min po 30 s rozgrzewki, przy tle Q5. Mieszanka z ADR 0077:
 * 70% punktów klienta i 30% panelu, kolejka 20 żądań w proporcjach mieszanki. Czas każdego żądania mierzymy
 * też osobno (od `setupRequest` do `onResponse`; połączenie ma jedno żądanie w toku), żeby mieć p95 według punktu.
 * Zaliczony przy p95 łącznie i każdego punktu poniżej 300 ms i braku 5xx.
 *
 * Pętla autocannon nie ma przerw między żądaniami, więc po przyspieszeniu API (grupa 11 iteracji 9, około 770 żądań/s)
 * jedno konto wysyła ponad 600 żądań na minutę (`RATE_LIMIT_PER_MIN`). `api-load` ma wyższy limit, żeby szybkie
 * odpowiedzi `429` nie zaniżały wyniku; ogranicznik dalej liczy każde żądanie, a kontrola wymaga zera `429`.
 */
import autocannon from 'autocannon';
import { customerTokens, operatorTokens, staffToken } from '../accounts.js';
import { apiUrl } from '../env.js';
import { api } from '../http.js';
import { check, type Scenario } from '../scenario.js';
import { summarize } from '../stats.js';

const TARGET_MS = 300;
/** Rynek w Rybniku (środek strefy parkowania P-01 z danych startowych). */
const NEAR = 'lat=50.09554&lon=18.54203';

const mix = (since: string): { key: string; path: string; weight: number; staff?: boolean; etag?: boolean }[] => [
  { key: 'GET /scooters/nearby', path: `/scooters/nearby?${NEAR}`, weight: 6 },
  { key: 'GET /rentals/current', path: '/rentals/current', weight: 3 },
  { key: 'GET /me/wallet', path: '/me/wallet', weight: 2 },
  { key: 'GET /zones', path: '/zones', weight: 2 },
  { key: 'GET /content/mobile', path: '/content/mobile', weight: 1, etag: true },
  {
    key: 'GET /admin/scooters',
    path: '/admin/scooters?fleetStatus=AVAILABLE,LOW_BATTERY&sort=-lastSeenAt&pageSize=25',
    weight: 2,
    staff: true,
  },
  {
    key: 'GET /admin/rentals',
    path: `/admin/rentals?startedAt.gte=${since}&sort=-startedAt&pageSize=25`,
    weight: 2,
    staff: true,
  },
  { key: 'GET /admin/dashboard/summary', path: '/admin/dashboard/summary', weight: 1, staff: true },
  { key: 'GET /admin/fleet/map', path: '/admin/fleet/map', weight: 1, staff: true },
];

export const q6: Scenario = {
  name: 'q6',
  title: 'Q6 czasy odpowiedzi REST przy 50 użytkownikach',
  async run({ accounts, options }) {
    const connections = Number(options.connections ?? 50);
    const duration = Number(options.seconds ?? 180);
    const customers = customerTokens(accounts);
    const staff = staffToken(accounts);
    const operators = operatorTokens(accounts);
    let operatorTurn = 0;
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const content = await fetch(`${apiUrl()}/content/mobile`);
    if (content.status !== 200) throw new Error(`/content/mobile: ${content.status}`);
    const etag = content.headers.get('etag') ?? '';
    const online = await api<{ total: number }>('/admin/scooters?online=true&pageSize=1', { token: staff() });

    let customerTurn = 0;
    const byKey = new Map<string, number[]>();
    const statuses = new Map<string, Record<number, number>>();
    // Kolejka przeplatana: po jednym żądaniu z każdego punktu, dopóki punkt ma wagę (6 + 3 + … = 20).
    const entries = mix(since);
    const order = Array.from({ length: Math.max(...entries.map((e) => e.weight)) }, (_, round) =>
      entries.filter((e) => e.weight > round),
    ).flat();
    const requests = order.map((entry) => ({
      method: 'GET',
      path: entry.path,
      setupRequest: (request: { path: string; headers?: Record<string, string> }, context: Record<string, unknown>) => {
        const token = entry.staff
          ? operators[operatorTurn++ % operators.length]!()
          : customers[customerTurn++ % customers.length]!();
        context.sentAt = performance.now();
        return {
          ...request,
          headers: { authorization: `Bearer ${token}`, ...(entry.etag ? { 'if-none-match': etag } : {}) },
        };
      },
      onResponse: (status: number, _body: string, context: Record<string, unknown>) => {
        if (!recording) return;
        const ms = performance.now() - (context.sentAt as number);
        (byKey.get(entry.key) ?? byKey.set(entry.key, []).get(entry.key)!).push(ms);
        const counts = statuses.get(entry.key) ?? statuses.set(entry.key, {}).get(entry.key)!;
        counts[status] = (counts[status] ?? 0) + 1;
      },
    }));

    let recording = false;
    await autocannon({ url: apiUrl(), connections, duration: 30, requests: requests as never });
    recording = true;
    const result = await autocannon({ url: apiUrl(), connections, duration, requests: requests as never, timeout: 10 });
    recording = false;

    const endpoints = Object.fromEntries(
      [...byKey.entries()].map(([key, samples]) => [
        key,
        { latencyMs: summarize(samples), statuses: statuses.get(key) },
      ]),
    );
    const all = summarize([...byKey.values()].flat());
    const slowest = Object.entries(endpoints).sort(([, a], [, b]) => b.latencyMs.p95 - a.latencyMs.p95)[0];
    const serverErrors = result['5xx'];
    // Limit żądań (ADR 0079) nie może zaniżyć wyniku: odpowiedź 429 byłaby szybka, ale nie obsłużyłaby żądania.
    const rateLimited = [...statuses.values()].reduce((sum, counts) => sum + (counts[429] ?? 0), 0);
    return {
      params: {
        connections,
        operators: operators.length,
        customers: customers.length,
        durationS: duration,
        warmupS: 30,
        onlineScooters: online.body.total,
        mix: mix(since).map(({ key, weight }) => ({ key, sharePct: weight * 5 })),
      },
      metrics: {
        requests: result.requests.total,
        requestsPerSecond: result.requests.average,
        autocannonLatencyMs: {
          p50: result.latency.p50,
          p90: result.latency.p90,
          p99: result.latency.p99,
          max: result.latency.max,
          average: result.latency.average,
        },
        latencyMs: all,
        endpoints,
        errors: result.errors,
        timeouts: result.timeouts,
        non2xx: result.non2xx,
      },
      checks: [
        check('p95 wszystkich żądań [ms]', all.p95, `< ${TARGET_MS}`, all.p95 < TARGET_MS),
        check(
          `p95 najwolniejszego punktu (${slowest?.[0] ?? '–'}) [ms]`,
          slowest?.[1].latencyMs.p95 ?? Number.NaN,
          `< ${TARGET_MS}`,
          (slowest?.[1].latencyMs.p95 ?? Infinity) < TARGET_MS,
        ),
        check('odpowiedzi 5xx', serverErrors, '= 0', serverErrors === 0),
        check('odpowiedzi 429 (limit żądań)', rateLimited, '= 0', rateLimited === 0),
        check(
          'błędy połączeń i przekroczenia czasu',
          result.errors + result.timeouts,
          '= 0',
          result.errors + result.timeouts === 0,
        ),
      ],
    };
  },
};
