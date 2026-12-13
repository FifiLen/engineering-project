/**
 * Q9 (bezpieczeństwo): zgadywanie kodu SMS dla numerów z zakresu niewydawanego (+48 100 …), w dwóch wariantach.
 * - **Po kolei:** 6 błędnych kodów. Zaliczony, gdy piąta próba kończy się `OTP_ATTEMPTS_EXCEEDED`, a szósta nie
 *   przechodzi (blokada trwa).
 * - **Równolegle** (S5, iteracja 9, grupa 4): `--parallel` błędnych kodów naraz (domyślnie 50). Zaliczony, gdy
 *   ocenione zostały najwyżej 4 kody z `OTP_INVALID` (piąty kończy się `OTP_ATTEMPTS_EXCEEDED`), żadna odpowiedź
 *   nie jest sukcesem, a licznik prób kodu w bazie wynosi 5.
 *
 * Q9 mierzy limit prób kodu w bazie (S5). Limit żądań na adres (ADR 0079, 10 na minutę) zatrzymałby scenariusz
 * wcześniej, więc `api-load` ma `RATE_LIMIT_AUTH_PER_MIN=1000`; limit na adres sprawdza `http-security.e2e.test.ts`.
 */
import pg from 'pg';
import { loadDatabaseUrl } from '../env.js';
import { api } from '../http.js';
import { check, type Scenario } from '../scenario.js';

const phoneFor = (run: number, variant: number) =>
  `+48100${String(900_000 + variant * 50_000 + run * 7 + (Date.now() % 997)).padStart(6, '0')}`;

async function requestCode(phone: string): Promise<void> {
  const otp = await api('/auth/otp', { method: 'POST', json: { phone } });
  if (otp.status !== 202) throw new Error(`/auth/otp: ${otp.status} ${JSON.stringify(otp.body)}`);
}

const verify = (phone: string, code: string) =>
  api<{ code?: string }>('/auth/otp/verify', { method: 'POST', json: { phone, code } }).then((res) =>
    `${res.status} ${res.body?.code ?? ''}`.trim(),
  );

export const q9: Scenario = {
  name: 'q9',
  title: 'Q9 zgadywanie kodu SMS',
  async run({ run, options }) {
    const sequentialPhone = phoneFor(run, 0);
    await requestCode(sequentialPhone);
    const codes: string[] = [];
    for (let i = 0; i < 6; i++) codes.push(await verify(sequentialPhone, '000000'));
    const fifth = codes[4] ?? '';
    const sixth = codes[5] ?? '';

    const parallel = Number(options.parallel ?? 50);
    const parallelPhone = phoneFor(run, 1);
    await requestCode(parallelPhone);
    // Kody kolejne od 000001: kod z bramki jest nieznany, więc szansa trafienia to `parallel` na milion.
    const burst = await Promise.all(
      Array.from({ length: parallel }, (_, i) => verify(parallelPhone, String(i + 1).padStart(6, '0'))),
    );
    const invalid = burst.filter((r) => r.endsWith('OTP_INVALID')).length;
    const succeeded = burst.filter((r) => r.startsWith('2')).length;
    const pool = new pg.Pool({ connectionString: loadDatabaseUrl().toString() });
    let attempts: number;
    try {
      const res = await pool.query<{ attempts: number }>(
        `SELECT attempts FROM otp_codes WHERE phone = $1 ORDER BY created_at DESC LIMIT 1`,
        [parallelPhone],
      );
      attempts = res.rows[0]?.attempts ?? -1;
    } finally {
      await pool.end();
    }

    return {
      params: {
        attempts: 6,
        parallel,
        phones: [sequentialPhone, parallelPhone].map((p) => p.replace(/\d{3}$/, '***')),
      },
      metrics: {
        responses: codes,
        parallelResponses: Object.fromEntries([...new Set(burst)].map((r) => [r, burst.filter((x) => x === r).length])),
        parallelAttemptsInDb: attempts,
      },
      checks: [
        check('piąta błędna próba', fifth, 'OTP_ATTEMPTS_EXCEEDED', fifth.endsWith('OTP_ATTEMPTS_EXCEEDED')),
        check('szósta próba', sixth, 'bez sukcesu (4xx)', /^4\d\d/.test(sixth)),
        check(`ocenione kody z ${parallel} równoległych (OTP_INVALID)`, invalid, '≤ 4', invalid <= 4),
        check('udane próby w serii równoległej', succeeded, '= 0', succeeded === 0),
        check('licznik prób kodu w bazie', attempts, '= 5', attempts === 5),
      ],
    };
  },
};
