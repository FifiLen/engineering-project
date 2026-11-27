/**
 * Raporty (D4 planu, ADR 0071): podgląd każdego z 6 raportów za 30 i 366 dni (10 wywołań kolejno) i eksport
 * PDF i XLSX za 366 dni (`report.ready` w pokoju operatora, czas z `startedAt` i `finishedAt`). Zaliczony przy
 * p95 podglądu za 366 dni poniżej 3 s i eksportach bez błędu w limicie migawki (45 s).
 */
import { REPORT_CODES, REPORT_FORMATS, type ReportRunView } from '@hulajnogi/shared';
import { staffToken } from '../accounts.js';
import { api, connectSocket } from '../http.js';
import { check, type Scenario } from '../scenario.js';
import { summarize } from '../stats.js';

const PREVIEW_TARGET_MS = 3000;
const SNAPSHOT_LIMIT_MS = 45_000;

/** Doba w czasie polskim (RRRR-MM-DD) przesunięta o `days` od dziś. */
const warsawDay = (days: number): string =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });

export const reports: Scenario = {
  name: 'reports',
  title: 'Raporty: podgląd i eksport na danych z 366 dni',
  async run({ accounts, options }) {
    const repeats = Number(options.repeats ?? 10);
    const staff = staffToken(accounts);
    const to = warsawDay(-1);
    const periods = { d30: warsawDay(-30), d366: warsawDay(-366) };
    const preview: Record<string, unknown> = {};
    const p95_366: Record<string, number> = {};
    const previewErrors: string[] = [];
    for (const code of REPORT_CODES) {
      for (const [label, from] of Object.entries(periods)) {
        const samples: number[] = [];
        for (let i = 0; i < repeats; i++) {
          const res = await api<{ code?: string }>(
            `/admin/reports/${code}/preview?preset=custom&from=${from}&to=${to}&compare=1`,
            {
              token: staff(),
            },
          );
          if (res.status !== 200) previewErrors.push(`${code} ${label}: ${res.status} ${res.body?.code ?? ''}`);
          else samples.push(res.ms);
        }
        const summary = summarize(samples);
        preview[`${code}.${label}`] = summary;
        if (label === 'd366') p95_366[code] = summary.p95;
      }
    }

    const socket = await connectSocket(staff());
    const exports: Record<
      string,
      {
        status: string;
        durationMs: number | null;
        errorCode: string | null;
        sizeBytes: number | null;
        pages: number | null;
      }
    > = {};
    try {
      for (const code of REPORT_CODES) {
        for (const format of REPORT_FORMATS) {
          const res = await api<ReportRunView & { code?: string }>(`/admin/reports/${code}/runs`, {
            token: staff(),
            method: 'POST',
            json: { format, params: { preset: 'custom', from: periods.d366, to } },
          });
          if (res.status !== 202) {
            exports[`${code}.${format}`] = {
              status: `${res.status} ${res.body?.code ?? ''}`,
              durationMs: null,
              errorCode: null,
              sizeBytes: null,
              pages: null,
            };
            continue;
          }
          const run = await new Promise<ReportRunView | null>((resolve) => {
            const timer = setTimeout(() => {
              socket.off('report.ready', listener);
              resolve(null);
            }, 120_000);
            const listener = (ready: ReportRunView) => {
              if (ready.id !== res.body.id) return;
              clearTimeout(timer);
              socket.off('report.ready', listener);
              resolve(ready);
            };
            socket.on('report.ready', listener);
          });
          exports[`${code}.${format}`] = run
            ? {
                status: run.status,
                durationMs:
                  run.startedAt && run.finishedAt ? Date.parse(run.finishedAt) - Date.parse(run.startedAt) : null,
                errorCode: run.errorCode,
                sizeBytes: run.fileSizeBytes,
                pages: run.pageCount,
              }
            : { status: 'BRAK report.ready w 120 s', durationMs: null, errorCode: null, sizeBytes: null, pages: null };
        }
      }
    } finally {
      socket.disconnect();
    }
    const slowestPreview = Object.entries(p95_366).sort(([, a], [, b]) => b - a)[0]!;
    const failed = Object.entries(exports).filter(([, e]) => e.status !== 'SUCCEEDED');
    const slowestExport = Math.max(...Object.values(exports).map((e) => e.durationMs ?? 0));
    return {
      params: { repeats, from366: periods.d366, from30: periods.d30, to, compare: true },
      metrics: { previewMs: preview, previewErrors, exports },
      checks: [
        check(
          `p95 podglądu za 366 dni, najwolniejszy (${slowestPreview[0]}) [ms]`,
          slowestPreview[1],
          `< ${PREVIEW_TARGET_MS}`,
          slowestPreview[1] < PREVIEW_TARGET_MS,
        ),
        check('błędy podglądu', previewErrors.length, '= 0', previewErrors.length === 0),
        check(
          'eksporty bez SUCCEEDED',
          failed.map(([k, e]) => `${k}: ${e.status} ${e.errorCode ?? ''}`).join('; ') || 'brak',
          'brak',
          failed.length === 0,
        ),
        check(
          'najdłuższe zadanie eksportu [ms]',
          slowestExport,
          `< ${SNAPSHOT_LIMIT_MS} (limit migawki)`,
          slowestExport < SNAPSHOT_LIMIT_MS,
        ),
      ],
    };
  },
};
