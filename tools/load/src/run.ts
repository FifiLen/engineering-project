/**
 * Pomiary (ADR 0077): `DATABASE_URL=…/hulajnogi_load pnpm load:run <scenariusz|all> [--runs 3] [opcje]`.
 * Scenariusze: q1 q2 q3 q4 q5 q6 q7 q8 q9 reports exports. Każdy przebieg zapisuje JSON w
 * `docs/obrona/pomiary/` z próbkami zajętości procesów; `pnpm load:report` składa zestawienie.
 * Tło Q5 (symulator z flotą) uruchamia się osobno: konfiguracje `api-load` i `simulator-load`.
 */
import { parseArgs } from 'node:util';
import { loadAccounts } from './accounts.js';
import { exitOnError, loadDatabaseUrl } from './env.js';
import { sampleProcesses } from './procs.js';
import { environment, writeResult } from './results.js';
import type { Scenario, ScenarioOutput } from './scenario.js';
import { exportsScenario } from './scenarios/exports.js';
import { q4, q5 } from './scenarios/fleet.js';
import { q1 } from './scenarios/q1.js';
import { q2 } from './scenarios/q2.js';
import { q3 } from './scenarios/q3.js';
import { q6 } from './scenarios/q6.js';
import { q7 } from './scenarios/q7.js';
import { q8 } from './scenarios/q8.js';
import { q9 } from './scenarios/q9.js';
import { reports } from './scenarios/reports.js';

const SCENARIOS: Scenario[] = [q1, q2, q3, q4, q5, q6, q7, q8, q9, reports, exportsScenario];

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      runs: { type: 'string', default: '3' },
      rounds: { type: 'string' },
      topups: { type: 'string' },
      rides: { type: 'string' },
      minutes: { type: 'string' },
      seconds: { type: 'string' },
      connections: { type: 'string' },
      keepalive: { type: 'string' },
      repeats: { type: 'string' },
      days: { type: 'string' },
      parallel: { type: 'string' },
    },
  });
  const name = positionals[0];
  const selected = name === 'all' ? SCENARIOS.filter((s) => s.name !== 'q5') : SCENARIOS.filter((s) => s.name === name);
  if (!name || selected.length === 0) {
    console.error(`Użycie: pnpm load:run <${SCENARIOS.map((s) => s.name).join('|')}|all> [--runs 3]`);
    process.exit(1);
  }
  const database = loadDatabaseUrl().pathname.slice(1);
  const accounts = loadAccounts(database);
  const env = await environment();
  const runs = Number(values.runs);
  for (const scenario of selected) {
    for (let run = 1; run <= runs; run++) {
      console.log(`\n▸ ${scenario.title}: przebieg ${run}/${runs}`);
      const startedAt = new Date().toISOString();
      const sampler = await sampleProcesses();
      let output: ScenarioOutput;
      try {
        output = await scenario.run({ accounts, run, options: values });
      } catch (error) {
        await sampler.stop();
        throw error;
      }
      const processes = await sampler.stop();
      const checks = [...output.checks, ...(scenario.processChecks?.(processes.series) ?? [])];
      const path = writeResult({
        scenario: scenario.name,
        run,
        startedAt,
        finishedAt: new Date().toISOString(),
        params: output.params,
        environment: env,
        metrics: output.metrics,
        checks,
        processes,
      });
      for (const c of checks) console.log(`  ${c.passed ? '✓' : '✗'} ${c.name}: ${c.value} (cel ${c.target})`);
      const api = processes.summary.find((p) => p.name === 'api');
      if (api)
        console.log(
          `  API: CPU śr. ${api.cpuAvgPct}% (maks. ${api.cpuMaxPct}%), RSS ${api.rssStartMb} → ${api.rssEndMb} MB`,
        );
      console.log(`  wynik: ${path}`);
    }
  }
}

main().catch(exitOnError);
