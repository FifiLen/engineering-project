/**
 * Q8 (odporność): hulajnoga wykonuje komendy, ale nie potwierdza (`silence` przez `simulator/control`, kontrakt
 * symulatora). Każdy przejazd na innej wyciszonej hulajnodze: czas od `POST /rentals` do `UNLOCK_FAILED` i brak
 * opłat (wpisów księgi i płatności z przejazdem). Zaliczony, gdy każdy przejazd kończy się `UNLOCK_FAILED` w
 * najwyżej 12 s, bez opłat.
 */
import { randomUUID } from 'node:crypto';
import { simulatorTopics, type RentalView, type SimulatorResult } from '@hulajnogi/shared';
import mqtt from 'mqtt';
import pg from 'pg';
import { customerTokens, staffToken } from '../accounts.js';
import { loadDatabaseUrl, mqttUrl } from '../env.js';
import { api, connectSocket } from '../http.js';
import { availableScooters, check, waitForRental, type Scenario } from '../scenario.js';
import { sleep, summarize } from '../stats.js';

const LIMIT_MS = 12_000;

async function control(client: mqtt.MqttClient, issuedBy: string, scooter: number, action: 'silence' | 'unsilence') {
  const commandId = randomUUID();
  const result = new Promise<SimulatorResult>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Brak wyniku ${action} #${scooter}`)), 10_000);
    const onMessage = (_topic: string, payload: Buffer) => {
      const parsed = JSON.parse(payload.toString()) as SimulatorResult;
      if (parsed.commandId !== commandId) return;
      clearTimeout(timer);
      client.off('message', onMessage);
      resolve(parsed);
    };
    client.on('message', onMessage);
  });
  await client.publishAsync(
    simulatorTopics.control,
    JSON.stringify({
      commandId,
      scooter,
      issuedBy,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      action,
      params: {},
    }),
    { qos: 1 },
  );
  return result;
}

export const q8: Scenario = {
  name: 'q8',
  title: 'Q8 brak potwierdzenia odblokowania',
  async run({ accounts, options }) {
    const rides = Number(options.rides ?? 30);
    const staff = staffToken(accounts);
    const customers = customerTokens(accounts);
    const scooters = (await availableScooters(staff(), accounts)).slice(-rides);
    const client = await mqtt.connectAsync(mqttUrl(), { clientId: `load-q8-${randomUUID().slice(0, 8)}` });
    await client.subscribeAsync(simulatorTopics.result, { qos: 1 });
    const samples: number[] = [];
    const failures: string[] = [];
    const rentalIds: string[] = [];
    try {
      for (const s of scooters) {
        const r = await control(client, accounts.staff.staffId, s.number, 'silence');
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
      for (const s of scooters)
        await control(client, accounts.staff.staffId, s.number, 'unsilence').catch(() => undefined);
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
