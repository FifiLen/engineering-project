/**
 * Zajętość procesów w czasie pomiaru (ADR 0077): API (proces nasłuchujący na porcie API), symulator i sam
 * generator obciążenia; `ps` co 5 s. Generator, symulator i API dzielą jeden komputer, więc wynik to pokazuje.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { apiUrl } from './env.js';

const run = promisify(execFile);

export interface ProcessSample {
  t: number;
  cpuPct: number;
  rssMb: number;
}

export interface ProcessSeries {
  name: string;
  pid: number | null;
  samples: ProcessSample[];
}

export interface ProcessSummary {
  name: string;
  pid: number | null;
  cpuAvgPct: number | null;
  cpuMaxPct: number | null;
  rssStartMb: number | null;
  rssEndMb: number | null;
  rssMaxMb: number | null;
}

async function output(file: string, args: string[]): Promise<string> {
  try {
    return (await run(file, args)).stdout;
  } catch {
    return '';
  }
}

async function findPids(): Promise<{ name: string; pid: number | null }[]> {
  const port = new URL(apiUrl()).port || '80';
  const api = (await output('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'])).trim().split('\n')[0];
  // Symulator z builda (`simulator/dist/main`) albo przez tsx (`… preflight.cjs … src/main.ts`, `simulator-load`).
  const simulator = (
    (await output('pgrep', ['-f', 'simulator/(src|dist)/main'])) ||
    (await output('pgrep', ['-f', 'preflight\\.cjs.*src/main\\.ts']))
  )
    .trim()
    .split('\n')[0];
  return [
    { name: 'api', pid: api ? Number(api) : null },
    { name: 'simulator', pid: simulator ? Number(simulator) : null },
    { name: 'load', pid: process.pid },
  ];
}

/** Próbkowanie do wywołania `stop()`; zwraca serie i podsumowanie. */
export async function sampleProcesses(intervalMs = 5000) {
  const series: ProcessSeries[] = (await findPids()).map((p) => ({ ...p, samples: [] }));
  const started = Date.now();
  const tick = async () => {
    const pids = series.filter((s) => s.pid !== null).map((s) => String(s.pid));
    if (pids.length === 0) return;
    const out = await output('ps', ['-o', 'pid=,%cpu=,rss=', '-p', pids.join(',')]);
    for (const line of out.trim().split('\n')) {
      const [pid, cpu, rss] = line.trim().split(/\s+/).map(Number);
      const target = series.find((s) => s.pid === pid);
      if (target && cpu !== undefined && rss !== undefined)
        target.samples.push({ t: Date.now() - started, cpuPct: cpu, rssMb: Math.round(rss / 102.4) / 10 });
    }
  };
  await tick();
  const timer = setInterval(() => void tick(), intervalMs);
  return {
    async stop(): Promise<{ series: ProcessSeries[]; summary: ProcessSummary[] }> {
      clearInterval(timer);
      await tick();
      const summary = series.map(({ name, pid, samples }) => {
        const cpu = samples.map((s) => s.cpuPct);
        const rss = samples.map((s) => s.rssMb);
        const avg = cpu.length ? Math.round((cpu.reduce((a, b) => a + b, 0) / cpu.length) * 10) / 10 : null;
        return {
          name,
          pid,
          cpuAvgPct: avg,
          cpuMaxPct: cpu.length ? Math.max(...cpu) : null,
          rssStartMb: rss[0] ?? null,
          rssEndMb: rss.at(-1) ?? null,
          rssMaxMb: rss.length ? Math.max(...rss) : null,
        };
      });
      return { series, summary };
    },
  };
}
