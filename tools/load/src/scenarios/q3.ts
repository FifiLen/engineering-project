/**
 * Q3 (responsywność): przejazdy po kolei, `POST /rentals` → `rental.updated` ze stanem `ACTIVE` w pokoju klienta
 * (komenda MQTT `unlock` i potwierdzenie z symulatora). Uruchamiany przy tle Q5. Zaliczony przy p95 poniżej
 * 2 s. Każdy przejazd kończy operator zdalnie.
 */
import type { RentalView } from '@hulajnogi/shared';
import { customerTokens, staffToken } from '../accounts.js';
import { api, connectSocket } from '../http.js';
import { availableScooters, check, remoteEnd, waitForRental, type Scenario } from '../scenario.js';
import { sleep, summarize } from '../stats.js';

const TARGET_MS = 2000;

export const q3: Scenario = {
  name: 'q3',
  title: 'Q3 czas odblokowania',
  async run({ accounts, options }) {
    const rides = Number(options.rides ?? 30);
    const staff = staffToken(accounts);
    const customers = customerTokens(accounts);
    const scooters = await availableScooters(staff(), accounts);
    const samples: number[] = [];
    const failures: string[] = [];
    for (let i = 0; i < rides; i++) {
      const token = customers[i % customers.length]!();
      const scooter = scooters[(i * 3) % scooters.length]!;
      const socket = await connectSocket(token);
      try {
        const active = waitForRental(socket, (r) => r.state === 'ACTIVE' || r.state === 'UNLOCK_FAILED', 15_000);
        const started = performance.now();
        const res = await api<RentalView & { code?: string }>('/rentals', {
          token,
          method: 'POST',
          json: { scooterId: scooter.id },
        });
        if (res.status !== 202) {
          failures.push(`#${scooter.number}: ${res.status} ${res.body?.code ?? ''}`);
          active.catch(() => undefined);
          continue;
        }
        const rental = await active.catch((e: Error) => {
          failures.push(`#${scooter.number}: ${e.message}`);
          return null;
        });
        if (rental?.state === 'ACTIVE') samples.push(performance.now() - started);
        else if (rental) failures.push(`#${scooter.number}: ${rental.state}`);
        await remoteEnd(staff(), res.body.id);
      } finally {
        socket.disconnect();
      }
      await sleep(500);
    }
    const summary = summarize(samples);
    return {
      params: { rides },
      metrics: { unlockMs: summary, failures },
      checks: [
        check('p95 odblokowania [ms]', summary.p95, `< ${TARGET_MS}`, summary.p95 < TARGET_MS),
        check('przejazdy bez ACTIVE', failures.length, '= 0', failures.length === 0),
      ],
    };
  },
};
