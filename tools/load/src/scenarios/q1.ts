/**
 * Q1 (spójność): 20 klientów naraz rezerwuje tę samą hulajnogę, 50 rund na różnych hulajnogach. Zaliczony, gdy
 * w każdej rundzie jest dokładnie jedna rezerwacja, a reszta dostaje `SCOOTER_UNAVAILABLE`, bez błędów 5xx.
 */
import { customerTokens, staffToken } from '../accounts.js';
import { api } from '../http.js';
import { availableScooters, check, type Scenario } from '../scenario.js';
import { summarize } from '../stats.js';

const CONTENDERS = 20;

export const q1: Scenario = {
  name: 'q1',
  title: 'Q1 równoległa rezerwacja tej samej hulajnogi',
  async run({ accounts, options }) {
    const rounds = Number(options.rounds ?? 50);
    const staff = staffToken(accounts);
    const customers = customerTokens(accounts);
    const scooters = (await availableScooters(staff(), accounts)).slice(0, rounds);
    if (scooters.length < rounds) throw new Error(`Za mało dostępnych hulajnóg: ${scooters.length} z ${rounds}.`);

    const winners: number[] = [];
    const codes: Record<string, number> = {};
    const latencies: number[] = [];
    let serverErrors = 0;
    for (const [round, scooter] of scooters.entries()) {
      // Inna dwudziestka klientów w każdej rundzie (rotacja po liście 50).
      const tokens = Array.from({ length: CONTENDERS }, (_, i) => customers[(round * 7 + i) % customers.length]!());
      const responses = await Promise.all(
        tokens.map((token) =>
          api<{ code?: string; id?: string }>('/reservations', {
            token,
            method: 'POST',
            json: { scooterId: scooter.id },
          }),
        ),
      );
      let won = 0;
      for (const [i, res] of responses.entries()) {
        latencies.push(res.ms);
        if (res.status >= 500) serverErrors++;
        if (res.status === 201) {
          won++;
          await api('/reservations/current', { token: tokens[i]!, method: 'DELETE' });
        } else {
          const code = `${res.status} ${res.body?.code ?? ''}`.trim();
          codes[code] = (codes[code] ?? 0) + 1;
        }
      }
      winners.push(won);
    }
    const exactlyOne = winners.filter((w) => w === 1).length;
    const otherCodes = Object.keys(codes).filter((c) => !c.endsWith('SCOOTER_UNAVAILABLE'));
    return {
      params: { rounds, contenders: CONTENDERS },
      metrics: {
        roundsWithExactlyOne: exactlyOne,
        winnersPerRound: winners,
        rejections: codes,
        latencyMs: summarize(latencies),
      },
      checks: [
        check('rundy z dokładnie jedną rezerwacją', exactlyOne, `= ${rounds}`, exactlyOne === rounds),
        check(
          'odrzucenia inne niż SCOOTER_UNAVAILABLE',
          otherCodes.join(', ') || 'brak',
          'brak',
          otherCodes.length === 0,
        ),
        check('odpowiedzi 5xx', serverErrors, '= 0', serverErrors === 0),
      ],
    };
  },
};
