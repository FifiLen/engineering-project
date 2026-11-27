/**
 * Q2 (spójność): 50 doładowań BLIK na atrapie operatora płatności; po webhooku atrapy test wysyła to samo
 * zdarzenie jeszcze 2 razy (treść z `payment_webhook_events`, podpis kluczem atrapy). Zaliczony, gdy każda
 * płatność ma dokładnie jeden wpis w księdze, a webhooki nie kończą się błędem 5xx.
 */
import { createHmac } from 'node:crypto';
import type { PaymentIntentResponse, PaymentView } from '@hulajnogi/shared';
import pg from 'pg';
import { customerTokens } from '../accounts.js';
import { fakeWebhookSecret, loadDatabaseUrl } from '../env.js';
import { api } from '../http.js';
import { check, type Scenario } from '../scenario.js';
import { sleep } from '../stats.js';

const AMOUNT = 1000;
const REPLAYS = 2;

/** Podpis w formacie `Stripe-Signature` jak w `apps/api/src/payments/provider/webhook-signature.ts`. */
function sign(body: string): string {
  const t = Math.floor(Date.now() / 1000);
  return `t=${t},v1=${createHmac('sha256', fakeWebhookSecret()).update(`${t}.${body}`).digest('hex')}`;
}

async function waitForStatus(token: string, paymentId: string): Promise<PaymentView['status']> {
  for (let i = 0; i < 60; i++) {
    const res = await api<PaymentView>(`/payments/${paymentId}`, { token });
    if (res.body?.status && res.body.status !== 'PENDING') return res.body.status;
    await sleep(250);
  }
  return 'PENDING';
}

async function waitForEvent(pool: pg.Pool, paymentId: string): Promise<unknown> {
  for (let i = 0; i < 60; i++) {
    const event = await pool.query<{ payload: unknown }>(
      `SELECT payload FROM payment_webhook_events WHERE payment_id = $1 AND type = 'payment_intent.succeeded'`,
      [paymentId],
    );
    if (event.rows[0]) return event.rows[0].payload;
    await sleep(250);
  }
  return null;
}

export const q2: Scenario = {
  name: 'q2',
  title: 'Q2 powtórzony webhook operatora płatności',
  async run({ accounts, options }) {
    const topups = Number(options.topups ?? 50);
    const customers = customerTokens(accounts);
    const pool = new pg.Pool({ connectionString: loadDatabaseUrl().toString() });
    const paymentIds: string[] = [];
    let replayErrors = 0;
    let notSucceeded = 0;
    try {
      for (let i = 0; i < topups; i++) {
        const token = customers[i % customers.length]!();
        const intent = await api<PaymentIntentResponse>('/me/wallet/topups', {
          token,
          method: 'POST',
          json: { amount: AMOUNT, method: 'BLIK', paymentMethodId: null },
        });
        if (intent.status !== 202 || !intent.body.clientSecret)
          throw new Error(`Doładowanie: ${intent.status} ${JSON.stringify(intent.body)}`);
        await api('/payments/fake/payment-intents/confirm', {
          token,
          method: 'POST',
          json: { clientSecret: intent.body.clientSecret, blikCode: '123456' },
        });
        if ((await waitForStatus(token, intent.body.paymentId)) !== 'SUCCEEDED') notSucceeded++;
        paymentIds.push(intent.body.paymentId);
        // Status bywa SUCCEEDED przed zapisem webhooka atrapy (sprawdzanie statusu u operatora), więc czekamy na zdarzenie.
        const payload = await waitForEvent(pool, intent.body.paymentId);
        if (payload === null) throw new Error(`Brak webhooka payment_intent.succeeded dla ${intent.body.paymentId}`);
        const body = JSON.stringify(payload);
        for (let r = 0; r < REPLAYS; r++) {
          const res = await api('/payments/webhooks/stripe', {
            method: 'POST',
            headers: { 'stripe-signature': sign(body), 'content-type': 'application/json' },
            json: payload,
          });
          if (res.status >= 300) replayErrors++;
        }
      }
      await sleep(1000);
      const ledger = await pool.query<{ payment_id: string; n: string }>(
        `SELECT payment_id, count(*) AS n FROM wallet_ledger WHERE payment_id = ANY($1::uuid[]) GROUP BY payment_id`,
        [paymentIds],
      );
      const once = ledger.rows.filter((r) => r.n === '1').length;
      const deliveries = await pool.query<{ total: string }>(
        `SELECT coalesce(sum(deliveries), 0) AS total FROM payment_webhook_events WHERE payment_id = ANY($1::uuid[]) AND type = 'payment_intent.succeeded'`,
        [paymentIds],
      );
      return {
        params: { topups, amountGrosze: AMOUNT, replays: REPLAYS },
        metrics: {
          paymentsWithOneLedgerEntry: once,
          notSucceeded,
          replayErrors,
          recordedDeliveries: Number(deliveries.rows[0]!.total),
        },
        checks: [
          check(
            'płatności z dokładnie jednym wpisem księgi',
            once,
            `= ${topups}`,
            once === topups && ledger.rowCount === topups,
          ),
          check('doładowania bez SUCCEEDED', notSucceeded, '= 0', notSucceeded === 0),
          check('błędy ponownych webhooków', replayErrors, '= 0', replayErrors === 0),
        ],
      };
    } finally {
      await pool.end();
    }
  },
};
