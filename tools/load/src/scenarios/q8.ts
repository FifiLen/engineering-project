/**
 * Q8 (odporność): hulajnoga wykonuje komendy, ale nie potwierdza (`silence` przez API i `simulator/control`,
 * kontrakt symulatora). Każdy przejazd na innej wyciszonej hulajnodze: czas od `POST /rentals` do `UNLOCK_FAILED` i brak
 * opłat (wpisów księgi i płatności z przejazdem). Zaliczony, gdy każdy przejazd kończy się `UNLOCK_FAILED` w
 * najwyżej 12 s, bez opłat.
 */
import {
  simulatorTopics,
  type RentalView,
  type SimulatorCommandAccepted,
  type SimulatorResult,
} from '@hulajnogi/shared';
import mqtt from 'mqtt';
import pg from 'pg';
import { customerTokens, staffToken } from '../accounts.js';
import { loadDatabaseUrl, mqttObserverOptions, mqttUrl } from '../env.js';
import { api, connectSocket } from '../http.js';
import { availableScooters, check, waitForRental, type Scenario } from '../scenario.js';
import { sleep, summarize } from '../stats.js';

const LIMIT_MS = 12_000;

/**
 * Polecenie symulatora przez API (`POST /admin/simulator/commands`, ADR 0059): narzędzie pomiarowe ma w brokerze
 * tylko konto `observer` do odczytu (ADR 0078), więc wynik czyta z `simulator/control/result`.
 */
async function control(client: mqtt.MqttClient, token: string, scooter: number, action: 'silence' | 'unsilence') {
  let commandId: string | null = null;
  const early = new Map<string, SimulatorResult>();
  let settle: ((r: SimulatorResult) => void) | null = null;
  const onMessage = (_topic: string, payload: Buffer) => {
    const parsed = JSON.parse(payload.toString()) as SimulatorResult;
    if (commandId === null) early.set(parsed.commandId, parsed);
    else if (parsed.commandId === commandId) settle?.(parsed);
  };
  client.on('message', onMessage);
  try {
    const res = await api<SimulatorCommandAccepted>('/admin/simulator/commands', {
      token,
      method: 'POST',
      json: { scooter, action, params: {} },
    });
    if (res.status !== 202) throw new Error(`${action} #${scooter}: HTTP ${res.status}`);
    commandId = res.body.commandId;
    const ready = early.get(commandId);
    if (ready) return ready;
    return await new Promise<SimulatorResult>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Brak wyniku ${action} #${scooter}`)), 10_000);
      settle = (r) => {
        clearTimeout(timer);
        resolve(r);
      };
    });
  } finally {
    client.off('message', onMessage);
  }
}

export const q8: Scenario = {
  name: 'q8',
  title: 'Q8 brak potwierdzenia odblokowania',
  async run({ accounts, options }) {
    const rides = Number(options.rides ?? 30);
    const staff = staffToken(accounts);
    const customers = customerTokens(accounts);
    const scooters = (await availableScooters(staff(), accounts)).slice(-rides);
    const client = await mqtt.connectAsync(mqttUrl(), mqttObserverOptions());
    await client.subscribeAsync(simulatorTopics.result, { qos: 1 });
    const samples: number[] = [];
    const failures: string[] = [];
    const rentalIds: string[] = [];
    try {
      for (const s of scooters) {
        const r = await control(client, staff(), s.number, 'silence');
        if (!r.ok) throw new Error(`silence #${s.number}: ${r.reason}`);
      }
      for (const [i, scooter] of scooters.entries()) {
        const token = customers[i % customers.length]!();
        const socket = await connectSocket(token);
        try {
          const failed = waitForRental(socket, (r) => r.state === 'UNLOCK_FAILED' || r.state === 'ACTIVE', 20_000);
          const started = performance.now();
          const res = await api<RentalView & { code?: string }>('/rentals', {
            token,
            method: 'POST',
            json: { scooterId: scooter.id },
          });
          if (res.status !== 202) {
            failed.catch(() => undefined);
            failures.push(`#${scooter.number}: ${res.status} ${res.body?.code ?? ''}`);
            continue;
          }
          rentalIds.push(res.body.id);
          const rental = await failed.catch((e: Error) => {
            failures.push(`#${scooter.number}: ${e.message}`);
            return null;
          });
          if (rental?.state === 'UNLOCK_FAILED') samples.push(performance.now() - started);
          else if (rental) failures.push(`#${scooter.number}: ${rental.state}`);
        } finally {
          socket.disconnect();
        }
      }
    } finally {
      for (const s of scooters) await control(client, staff(), s.number, 'unsilence').catch(() => undefined);
      await client.endAsync();
    }
    await sleep(1000);
    const pool = new pg.Pool({ connectionString: loadDatabaseUrl().toString() });
    let charges: number;
    try {
      const res = await pool.query<{ n: string }>(
        `SELECT (SELECT count(*) FROM wallet_ledger WHERE rental_id = ANY($1::uuid[]))
              + (SELECT count(*) FROM payments WHERE rental_id = ANY($1::uuid[])) AS n`,
        [rentalIds],
      );
      charges = Number(res.rows[0]!.n);
    } finally {
      await pool.end();
    }
    const summary = summarize(samples);
    return {
      params: { rides },
      metrics: { unlockFailedMs: summary, failures, charges },
      checks: [
        check('przejazdy zakończone UNLOCK_FAILED', samples.length, `= ${rides}`, samples.length === rides),
        check('najdłuższy czas do UNLOCK_FAILED [ms]', summary.max, `≤ ${LIMIT_MS}`, summary.max <= LIMIT_MS),
        check('opłaty za nieudane odblokowania', charges, '= 0', charges === 0),
      ],
    };
  },
};
