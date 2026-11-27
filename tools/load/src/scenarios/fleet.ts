/**
 * Q4 i Q5 (responsywność i wydajność telemetrii): panel w pokoju `fleet` liczy dla każdej pozycji w
 * `fleet.updates` czas od odczytu w hulajnodze (`lastSeenAt` = `ts` z symulatora) do odebrania zdarzenia.
 * Obejmuje okno zbierania telemetrii w API (`TELEMETRY_FLUSH_MS`, 1 s). Q5 dzieli pomiar na okna 5-minutowe i
 * porównuje liczbę zapisanych odczytów z oczekiwaną (flota × czas / 5 s).
 */
import pg from 'pg';
import { staffToken } from '../accounts.js';
import { loadDatabaseUrl } from '../env.js';
import { connectSocket } from '../http.js';
import { check, type Scenario, type ScenarioContext } from '../scenario.js';
import { sleep, summarize, type LatencySummary } from '../stats.js';

const TARGET_MS = 2000;
const WARMUP_MS = 30_000;
const TELEMETRY_INTERVAL_MS = 5000;

interface FleetMeasurement {
  windows: (LatencySummary & { fromS: number })[];
  overall: LatencySummary;
  updates: number;
  readings: number;
  stored: number;
  expected: number;
  fleet: number;
}

async function measure(ctx: ScenarioContext, durationMs: number, windowMs: number): Promise<FleetMeasurement> {
  const socket = await connectSocket(staffToken(ctx.accounts)());
  const ack = await new Promise<{ ok: boolean }>((resolve) => socket.emit('fleet.subscribe', resolve));
  if (!ack.ok) throw new Error('fleet.subscribe odrzucone');
  const lastSeen = new Map<number, string>();
  let recording = false;
  let current: number[] = [];
  const all: number[] = [];
  const windows: FleetMeasurement['windows'] = [];
  let updates = 0;
  socket.on('fleet.updates', (items) => {
    const now = Date.now();
    if (recording) updates++;
    for (const item of items) {
      if (item.number === ctx.accounts.probe.number || !item.lastSeenAt) continue;
      if (lastSeen.get(item.number) === item.lastSeenAt) continue;
      lastSeen.set(item.number, item.lastSeenAt);
      if (!recording) continue;
      const lag = now - Date.parse(item.lastSeenAt);
      current.push(lag);
      all.push(lag);
    }
  });
  await sleep(WARMUP_MS);
  const from = new Date();
  recording = true;
  let windowStart = Date.now();
  const startedAt = windowStart;
  while (Date.now() - startedAt < durationMs) {
    await sleep(Math.min(windowMs, durationMs - (Date.now() - startedAt)));
    windows.push({ ...summarize(current), fromS: Math.round((windowStart - startedAt) / 1000) });
    current = [];
    windowStart = Date.now();
  }
  recording = false;
  const to = new Date();
  socket.disconnect();
  // Zapis partii trwa najwyżej jedno okno; odczyty z ostatnich sekund mogą jeszcze czekać w buforze.
  await sleep(2000);
  const pool = new pg.Pool({ connectionString: loadDatabaseUrl().toString() });
  try {
    const stored = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM telemetry t JOIN scooters s ON s.id = t.scooter_id
        WHERE t.recorded_at >= $1 AND t.recorded_at < $2 AND s.number <> $3`,
      [from, to, ctx.accounts.probe.number],
    );
    const fleet = lastSeen.size;
    const expected = Math.floor((fleet * (to.getTime() - from.getTime())) / TELEMETRY_INTERVAL_MS);
    return {
      windows,
      overall: summarize(all),
      updates,
      readings: all.length,
      stored: Number(stored.rows[0]!.n),
      expected,
      fleet,
    };
  } finally {
    await pool.end();
  }
}

export const q4: Scenario = {
  name: 'q4',
  title: 'Q4 opóźnienie pozycji na mapie panelu',
  async run(ctx) {
    const minutes = Number(ctx.options.minutes ?? 5);
    const m = await measure(ctx, minutes * 60_000, minutes * 60_000);
    return {
      params: { minutes, warmupS: WARMUP_MS / 1000 },
      metrics: { lagMs: m.overall, fleet: m.fleet, updates: m.updates },
      checks: [check('p95 opóźnienia pozycji [ms]', m.overall.p95, `< ${TARGET_MS}`, m.overall.p95 < TARGET_MS)],
    };
  },
};

export const q5: Scenario = {
  name: 'q5',
  title: 'Q5 telemetria floty przez 30 min',
  async run(ctx) {
    const minutes = Number(ctx.options.minutes ?? 30);
    const m = await measure(ctx, minutes * 60_000, 5 * 60_000);
    const first = m.windows[0]!;
    const last = m.windows.at(-1)!;
    const missingPct = m.expected > 0 ? Math.max(0, Math.round((1 - m.stored / m.expected) * 10_000) / 100) : 100;
    return {
      params: {
        minutes,
        windowMinutes: 5,
        warmupS: WARMUP_MS / 1000,
        telemetryIntervalS: TELEMETRY_INTERVAL_MS / 1000,
      },
      metrics: {
        fleet: m.fleet,
        lagMs: m.overall,
        windows: m.windows,
        updates: m.updates,
        stored: m.stored,
        expected: m.expected,
        missingPct,
      },
      checks: [
        check('flota wysyłająca telemetrię', m.fleet, '≥ 500', m.fleet >= 500),
        check('p95 ostatniego okna [ms]', last.p95, `< ${TARGET_MS}`, last.p95 < TARGET_MS),
        check(
          'wzrost p95 ostatniego okna wobec pierwszego',
          `${Math.round((last.p95 / first.p95 - 1) * 100)}%`,
          '≤ 20%',
          last.p95 <= first.p95 * 1.2,
        ),
        check('brakujące odczyty', `${missingPct}%`, '≤ 0,1%', missingPct <= 0.1),
      ],
    };
  },
  processChecks(series) {
    // Pamięć API: najwyższe RSS w ostatnich 5 min wobec pierwszych 5 min po rozgrzewce.
    const api = series.find((s) => s.name === 'api')?.samples ?? [];
    const end = api.at(-1)?.t ?? 0;
    const first = api.filter((s) => s.t >= WARMUP_MS && s.t < WARMUP_MS + 5 * 60_000).map((s) => s.rssMb);
    const last = api.filter((s) => s.t >= end - 5 * 60_000).map((s) => s.rssMb);
    if (!first.length || !last.length) return [check('pamięć API bez stałego wzrostu', 'brak próbek', '≤ +25%', false)];
    const growth = Math.max(...last) / Math.max(...first) - 1;
    return [
      check(
        'wzrost pamięci API (ostatnie 5 min wobec pierwszych)',
        `${Math.round(growth * 100)}%`,
        '≤ +25%',
        growth <= 0.25,
      ),
    ];
  },
};
