/**
 * Wynik przebiegu (ADR 0077): JSON w `docs/obrona/pomiary/{rrrr-mm-dd}-{scenariusz}-{n}.json` z commitem,
 * parametrami, środowiskiem, podsumowaniem próbek, oceną celu i zajętością procesów.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { repoRoot, resultsDir } from './env.js';
import type { ProcessSeries, ProcessSummary } from './procs.js';

const run = promisify(execFile);

async function output(file: string, args: string[], cwd = repoRoot): Promise<string> {
  try {
    return (await run(file, args, { cwd })).stdout.trim();
  } catch {
    return '';
  }
}

export interface Environment {
  commit: string;
  dirty: boolean;
  node: string;
  os: string;
  cpu: string;
  cores: number;
  memoryGb: number;
  docker: string;
  images: string[];
}

export async function environment(): Promise<Environment> {
  const compose = readFileSync(join(repoRoot, 'infra', 'docker-compose.yml'), 'utf8');
  const images = [...new Set([...compose.matchAll(/image:\s*(\S+)/g)].map((m) => m[1]!))];
  return {
    commit: await output('git', ['rev-parse', '--short', 'HEAD']),
    dirty: (await output('git', ['status', '--porcelain', '--untracked-files=no'])) !== '',
    node: process.version,
    os: `${await output('sw_vers', ['-productName'])} ${await output('sw_vers', ['-productVersion'])}`.trim(),
    cpu: cpus()[0]?.model ?? 'nieznany',
    cores: cpus().length,
    memoryGb: Math.round(totalmem() / 2 ** 30),
    docker: await output('docker', ['version', '--format', '{{.Server.Version}}']),
    images,
  };
}

/** Ocena celu: wynik liczbowy, próg i kierunek („poniżej” albo „równo”). */
export interface Check {
  name: string;
  value: number | string | boolean;
  target: string;
  passed: boolean;
}

export interface RunResult {
  scenario: string;
  run: number;
  startedAt: string;
  finishedAt: string;
  params: Record<string, unknown>;
  environment: Environment;
  metrics: Record<string, unknown>;
  checks: Check[];
  passed: boolean;
  processes: { summary: ProcessSummary[]; series: ProcessSeries[] };
}

export function writeResult(result: Omit<RunResult, 'passed'>): string {
  mkdirSync(resultsDir, { recursive: true });
  const day = result.startedAt.slice(0, 10);
  const path = join(resultsDir, `${day}-${result.scenario}-${result.run}.json`);
  const full: RunResult = { ...result, passed: result.checks.every((c) => c.passed) };
  writeFileSync(path, `${JSON.stringify(full, null, 2)}\n`);
  return path;
}
