/**
 * Eksport list (ADR 0073): 4 eksporty XLSX listy przejazdów naraz (filtr okresu tak, żeby było poniżej 50 000
 * wierszy). Oczekiwane: 3 pliki i jedno `429 LIST_EXPORT_BUSY`. W trakcie żądanie listy co 500 ms mierzy
 * wpływ na zwykłe zapytania panelu. Zaliczony przy 3 plikach, jednym 429 i braku 5xx.
 */
import { rentalsResource } from '@hulajnogi/shared';
import { staffToken } from '../accounts.js';
import { apiUrl } from '../env.js';
import { api } from '../http.js';
import { check, type Scenario } from '../scenario.js';
import { sleep, summarize } from '../stats.js';

export const exportsScenario: Scenario = {
  name: 'exports',
  title: 'Równoległe eksporty list',
  async run({ accounts, options }) {
    const days = Number(options.days ?? 100);
    const staff = staffToken(accounts);
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const query = { 'startedAt.gte': since, sort: '-startedAt' };
    const count = await api<{ total: number }>(`/admin/rentals?startedAt.gte=${encodeURIComponent(since)}&pageSize=1`, {
      token: staff(),
    });
    const columns = Object.entries(rentalsResource.fields).map(([field]) => ({ field, label: field }));

    let running = true;
    const probe: number[] = [];
    const probing = (async () => {
      while (running) {
        const res = await api('/admin/scooters?pageSize=25', { token: staff() });
        if (res.status === 200) probe.push(res.ms);
        await sleep(500);
      }
    })();

    const started = performance.now();
    const results = await Promise.all(
      Array.from({ length: 4 }, async () => {
        const t0 = performance.now();
        const res = await fetch(`${apiUrl()}/admin/rentals/export`, {
          method: 'POST',
          headers: { authorization: `Bearer ${staff()}`, 'content-type': 'application/json' },
          body: JSON.stringify({ query, format: 'xlsx', columns }),
        });
        const body = Buffer.from(await res.arrayBuffer());
        const code = res.status === 200 ? null : ((JSON.parse(body.toString()) as { code?: string }).code ?? null);
        return {
          status: res.status,
          code,
          bytes: res.status === 200 ? body.length : 0,
          ms: Math.round(performance.now() - t0),
        };
      }),
    );
    const totalMs = Math.round(performance.now() - started);
    running = false;
    await probing;

    const files = results.filter((r) => r.status === 200).length;
    const busy = results.filter((r) => r.status === 429 && r.code === 'LIST_EXPORT_BUSY').length;
    const serverErrors = results.filter((r) => r.status >= 500).length;
    return {
      params: { days, rows: count.body.total, columns: columns.length, parallel: 4 },
      metrics: { results, totalMs, panelListDuringExportMs: summarize(probe) },
      checks: [
        check('wiersze w eksporcie', count.body.total, '≤ 50 000', count.body.total <= 50_000),
        check('pliki XLSX', files, '= 3', files === 3),
        check('odpowiedzi 429 LIST_EXPORT_BUSY', busy, '= 1', busy === 1),
        check('odpowiedzi 5xx', serverErrors, '= 0', serverErrors === 0),
      ],
    };
  },
};
