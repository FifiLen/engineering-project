/**
 * Baza pomiarowa (ADR 0077): `DATABASE_URL=…/hulajnogi_load pnpm load:prepare [--fresh] [--fleet 501]
 * [--days 366] [--rides-per-day 400] [--seed 2026] [--customers 50]`.
 * Bez bazy: tworzy ją, migruje, wstawia dane startowe z flotą `--fleet` (symulator jeździ `--fleet − 1`
 * hulajnogami, najwyższy numer udaje proces Q7) i dane historyczne z generatora (ADR 0075). Zawsze: konta
 * pomiarowe z nowymi sesjami (poprzednie sesje pomiarowe są unieważniane) i saldem przez `sp_wallet_post`.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { saveAccounts } from './accounts.js';
import { exitOnError, loadDatabaseUrl, repoRoot } from './env.js';

const LOAD_DEVICE = 'tools/load';
/** Saldo klienta przed pomiarami: rezerwacje i przejazdy Q1, Q3 i Q8 nie mogą trafić na minimalne saldo. */
const TOPUP_GROSZE = 20_000;

function step(title: string, command: string[], env: Record<string, string>): void {
  console.log(`\n▸ ${title}`);
  const result = spawnSync('pnpm', command, { cwd: repoRoot, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0) throw new Error(`Krok „${title}” zakończył się kodem ${result.status}.`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      fresh: { type: 'boolean', default: false },
      fleet: { type: 'string', default: '501' },
      days: { type: 'string', default: '366' },
      'rides-per-day': { type: 'string', default: '400' },
      seed: { type: 'string', default: '2026' },
      customers: { type: 'string', default: '50' },
      operators: { type: 'string', default: '10' },
    },
  });
  const url = loadDatabaseUrl();
  const database = url.pathname.slice(1);
  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const admin = new pg.Pool({ connectionString: adminUrl.toString() });
  let exists: boolean;
  try {
    exists = (await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])).rowCount === 1;
    if (exists && values.fresh) {
      console.log(`Usuwam bazę ${database} (--fresh).`);
      await admin.query(`DROP DATABASE ${pg.escapeIdentifier(database)} WITH (FORCE)`);
      exists = false;
    }
    if (!exists) await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(database)}`);
  } finally {
    await admin.end();
  }

  const env = { DATABASE_URL: url.toString() };
  if (!exists) {
    step('Migracje', ['db:migrate'], env);
    step(`Dane startowe (flota ${values.fleet})`, ['db:seed'], {
      ...env,
      SEED_FLEET_SIZE: values.fleet,
      SEED_SAMPLE_RENTALS: '0',
    });
    step(
      `Dane historyczne (${values.days} dób, ${values['rides-per-day']} przejazdów na dobę)`,
      ['db:history', '--days', values.days, '--rides-per-day', values['rides-per-day'], '--seed', values.seed],
      env,
    );
  } else {
    console.log(`Baza ${database} istnieje: tylko konta pomiarowe (--fresh odtwarza bazę).`);
  }

  const pool = new pg.Pool({ connectionString: url.toString() });
  try {
    const count = Number(values.customers);
    const accounts = await pool.query<{ id: string; phone: string }>(
      `SELECT u.id, u.phone FROM users u
        WHERE u.status = 'ACTIVE'
          AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.user_id = u.id AND r.state NOT IN ('ENDED', 'EXPIRED', 'UNLOCK_FAILED'))
        ORDER BY u.created_at, u.id LIMIT $1`,
      [count],
    );
    if (accounts.rowCount !== count)
      throw new Error(`W bazie jest tylko ${accounts.rowCount} klientów bez otwartego przejazdu.`);
    await pool.query(`UPDATE sessions SET revoked_at = now() WHERE device_name = $1 AND revoked_at IS NULL`, [
      LOAD_DEVICE,
    ]);
    await pool.query(`UPDATE staff_sessions SET revoked_at = now() WHERE user_agent = $1 AND revoked_at IS NULL`, [
      LOAD_DEVICE,
    ]);
    const customers = [];
    for (const user of accounts.rows) {
      const session = await pool.query<{ id: string }>(
        `INSERT INTO sessions (user_id, refresh_token_hash, device_name, expires_at)
         VALUES ($1, $2, $3, now() + interval '30 days') RETURNING id`,
        [user.id, `load:${randomUUID()}`, LOAD_DEVICE],
      );
      await pool.query(
        `CALL sp_wallet_post($1, 'ADJUSTMENT', $2, NULL, NULL, NULL, NULL, 'GOODWILL', NULL, NULL, NULL)`,
        [user.id, TOPUP_GROSZE],
      );
      customers.push({ userId: user.id, sessionId: session.rows[0]!.id, phone: user.phone });
    }

    const staff = await pool.query<{ id: string }>(
      `SELECT s.id FROM staff s JOIN staff_roles sr ON sr.staff_id = s.id JOIN roles r ON r.id = sr.role_id
        WHERE s.active AND r.name = 'Administrator' ORDER BY s.created_at LIMIT 1`,
    );
    if (!staff.rows[0]) throw new Error('Brak aktywnego operatora z rolą Administrator (dane startowe).');
    const staffSession = await pool.query<{ id: string }>(
      `INSERT INTO staff_sessions (staff_id, refresh_token_hash, user_agent, expires_at)
       VALUES ($1, $2, $3, now() + interval '30 days') RETURNING id`,
      [staff.rows[0].id, `load:${randomUUID()}`, LOAD_DEVICE],
    );

    // Operatorzy pomiarowi (ADR 0079): limit ogólny liczy się na tożsamość, więc ruch panelu w Q6 (około 30% żądań)
    // rozkładamy na kilka kont, jak przy kilku dyspozytorach, zamiast tysięcy żądań na minutę z jednego operatora.
    const operators = [{ staffId: staff.rows[0].id, sessionId: staffSession.rows[0]!.id }];
    for (let i = 1; i < Number(values.operators); i++) {
      const operator = await pool.query<{ id: string }>(
        `INSERT INTO staff (email, name) VALUES ($1, $2)
         ON CONFLICT (email) DO UPDATE SET active = true RETURNING id`,
        [`operator-pomiarowy-${i}@load.local`, `Operator pomiarowy ${i}`],
      );
      const id = operator.rows[0]!.id;
      await pool.query(
        `INSERT INTO staff_roles (staff_id, role_id) SELECT $1, id FROM roles WHERE name = 'Administrator'
         ON CONFLICT DO NOTHING`,
        [id],
      );
      const session = await pool.query<{ id: string }>(
        `INSERT INTO staff_sessions (staff_id, refresh_token_hash, user_agent, expires_at)
         VALUES ($1, $2, $3, now() + interval '30 days') RETURNING id`,
        [id, `load:${randomUUID()}`, LOAD_DEVICE],
      );
      operators.push({ staffId: id, sessionId: session.rows[0]!.id });
    }

    const probe = await pool.query<{ id: string; number: number }>(
      `SELECT id, number FROM scooters ORDER BY number DESC LIMIT 1`,
    );
    saveAccounts({
      database,
      createdAt: new Date().toISOString(),
      customers,
      staff: operators[0]!,
      operators,
      probe: probe.rows[0]!,
    });
    const scooters = await pool.query<{ n: string }>('SELECT count(*) AS n FROM scooters');
    console.log(
      `\nKonta pomiarowe: ${customers.length} klientów (saldo +${TOPUP_GROSZE / 100} zł), ${operators.length} operatorów, hulajnoga pomiarowa #${probe.rows[0]!.number}.`,
    );
    console.log(`Flota w bazie: ${scooters.rows[0]!.n}; symulator: SIM_FLEET_SIZE=${Number(scooters.rows[0]!.n) - 1}.`);
  } finally {
    await pool.end();
  }
}

main().catch(exitOnError);
