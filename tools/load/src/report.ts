/**
 * Zestawienie pomiarów (ADR 0077): `pnpm load:report` czyta `docs/obrona/pomiary/*.json` i zapisuje
 * `docs/obrona/pomiary/README.md`. Dla każdego scenariusza bierze najnowszą serię przebiegów (ten sam dzień i
 * commit) i podaje medianę każdej liczbowej oceny oraz liczbę zaliczonych przebiegów.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resultsDir } from './env.js';
import type { RunResult } from './results.js';
import { median } from './stats.js';

const TITLES: Record<string, string> = {
  q1: 'Q1 równoległa rezerwacja',
  q2: 'Q2 powtórzony webhook',
  q3: 'Q3 czas odblokowania',
  q4: 'Q4 opóźnienie pozycji w panelu',
  q5: 'Q5 telemetria 500 hulajnóg przez 30 min',
  q6: 'Q6 czasy odpowiedzi REST',
  q7: 'Q7 wykrycie utraty łączności',
  q8: 'Q8 brak potwierdzenia odblokowania',
  q9: 'Q9 zgadywanie kodu SMS',
  reports: 'Raporty na 366 dniach',
  exports: 'Równoległe eksporty list',
};

function main() {
  const results = readdirSync(resultsDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ file: f, result: JSON.parse(readFileSync(join(resultsDir, f), 'utf8')) as RunResult }));
  const byScenario = new Map<string, typeof results>();
  for (const r of results)
    (byScenario.get(r.result.scenario) ?? byScenario.set(r.result.scenario, []).get(r.result.scenario)!).push(r);

  const env = results.at(-1)?.result.environment;
  const lines = [
    '# Pomiary wydajności i jakości',
    '',
    'Metoda: [ADR 0077](../../adr/0077-metoda-testow-wydajnosci.md). Plik generuje `pnpm load:report` z wyników w tym katalogu; nie edytować ręcznie.',
    '',
    env
      ? `Środowisko: ${env.cpu} (${env.cores} rdzeni), ${env.memoryGb} GB, ${env.os}, Node ${env.node}, Docker ${env.docker}. Generator obciążenia, symulator i API na tym samym komputerze.`
      : '',
    '',
    '| Scenariusz | Ocena | Wynik (mediana) | Cel | Zaliczone przebiegi | Commit, data |',
    '|---|---|---|---|---|---|',
  ];
  for (const [scenario, runs] of [...byScenario.entries()].sort(
    ([a], [b]) => Object.keys(TITLES).indexOf(a) - Object.keys(TITLES).indexOf(b),
  )) {
    const latest = runs.sort((a, b) => a.result.startedAt.localeCompare(b.result.startedAt)).at(-1)!.result;
    const series = runs.filter(
      (r) =>
        r.result.environment.commit === latest.environment.commit &&
        r.result.startedAt.slice(0, 10) === latest.startedAt.slice(0, 10),
    );
    const passed = series.filter((r) => r.result.passed).length;
    for (const [i, c] of latest.checks.entries()) {
      const values = series.map((r) => r.result.checks[i]?.value);
      const numeric = values.every((v) => typeof v === 'number');
      const value = numeric ? median(values as number[]) : String(values.at(-1));
      // Nazwa oceny może zawierać punkt (najwolniejszy punkt Q6 bywa inny w każdym przebiegu): bierzemy ją z przebiegu,
      // którego wartość jest medianą, żeby podpis pasował do liczby.
      const name = series.find((r) => r.result.checks[i]?.value === value)?.result.checks[i]?.name ?? c.name;
      lines.push(
        `| ${i === 0 ? (TITLES[scenario] ?? scenario) : ''} | ${name} | ${value} | ${c.target} | ${i === 0 ? `${passed}/${series.length}` : ''} | ${i === 0 ? `${latest.environment.commit}${latest.environment.dirty ? ' (zmiany)' : ''}, ${latest.startedAt.slice(0, 10)}` : ''} |`,
      );
    }
  }
  writeFileSync(join(resultsDir, 'README.md'), `${lines.join('\n')}\n`);
  console.log(`Zestawienie: ${join(resultsDir, 'README.md')}`);
}

main();
