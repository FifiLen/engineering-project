/**
 * Baza demonstracyjna (ADR 0082) na prawdziwym PostgreSQL: blokada nazwy, konta operatorów w czterech rolach
 * z danych startowych, linki aktywacji tylko dla kont bez hasła i klient pokazowy ze zgodami i saldem.
 * Baza powstaje na serwerze z DATABASE_URL i znika na końcu.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDemoCustomer,
  DEMO_ADMIN,
  DEMO_CUSTOMER,
  DEMO_STAFF,
  demoDatabaseName,
  demoInvitations,
  DemoRefusedError,
} from './demo.js';
import { runMigrations } from './migrator.js';
import type { PlacesFile } from './places.js';
import { seedDatabase } from './seed.js';
import { hashToken } from './tokens.js';

const adminUrl = process.env.DATABASE_URL;
const name = `hulajnogi_demo_test_${randomUUID().slice(0, 8)}`;

// Syntetyczne współrzędne testowe (nie są to prawdziwe miejsca w Rybniku).
const places: PlacesFile = {
  city: 'Test',
  note: '',
  serviceArea: { code: 'AREA-TEST', name: 'Obszar testowy', centerPlace: 'P-01', radiusM: 3000 },
  places: [
    { code: 'P-01', name: 'Centrum', query: '', type: 'PARKING', radiusM: 50, capacity: 20, lat: 50.0, lon: 18.5 },
    { code: 'P-02', name: 'Północ', query: '', type: 'PARKING', radiusM: 50, capacity: 20, lat: 50.01, lon: 18.5 },
  ],
};

describe('nazwa bazy demonstracyjnej (ADR 0082)', () => {
  it('przyjmuje tylko osobną bazę z końcówką _demo', () => {
    expect(demoDatabaseName('hulajnogi_demo', 'hulajnogi')).toBe('hulajnogi_demo');
    expect(() => demoDatabaseName('hulajnogi', 'hulajnogi_dev')).toThrow(DemoRefusedError);
    expect(() => demoDatabaseName('Hulajnogi_demo', 'hulajnogi')).toThrow(DemoRefusedError);
    expect(() => demoDatabaseName('x_demo; DROP', 'hulajnogi')).toThrow(DemoRefusedError);
    expect(() => demoDatabaseName('praca_demo', 'praca_demo')).toThrow(DemoRefusedError);
  });
});

describe.skipIf(!adminUrl)('konta bazy demonstracyjnej (ADR 0082)', () => {
  let admin: Pool;
  let pool: Pool;

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE ${name}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${name}`;
    pool = new Pool({ connectionString: url.toString() });
    pool.on('error', () => undefined);
    await runMigrations(pool);
    await seedDatabase(pool, {
      places,
      fleetSize: 3,
      sampleRentals: 0,
      admin: DEMO_ADMIN,
      staff: DEMO_STAFF,
      documents: [
        { slug: 'regulamin', name: 'Regulamin', consentType: 'TERMS', title: 'Regulamin', bodyMd: 'Treść.' },
        {
          slug: 'polityka-prywatnosci',
          name: 'Polityka prywatności',
          consentType: 'PRIVACY',
          title: 'Polityka prywatności',
          bodyMd: 'Treść.',
        },
      ],
    });
  });

  afterAll(async () => {
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
  });

  it('dane startowe zakładają cztery konta bez hasła, każde w swojej roli', async () => {
    const { rows } = await pool.query<{ email: string; role: string; password: boolean }>(
      `SELECT s.email, r.name AS role, s.password_hash IS NOT NULL AS password
         FROM staff s JOIN staff_roles sr ON sr.staff_id = s.id JOIN roles r ON r.id = sr.role_id
        ORDER BY r.name`,
    );
    expect(rows).toEqual([
      { email: DEMO_ADMIN.email, role: 'Administrator', password: false },
      { email: 'dyspozytor@demo.hulajnogi.local', role: 'Dyspozytor', password: false },
      { email: 'redaktor@demo.hulajnogi.local', role: 'Redaktor', password: false },
      { email: 'serwisant@demo.hulajnogi.local', role: 'Serwisant', password: false },
    ]);
  });

  it('linki aktywacji tylko dla kont bez hasła; nowy link unieważnia poprzedni', async () => {
    const first = await demoInvitations(pool);
    expect(first.map((i) => i.role)).toEqual(['Administrator', 'Dyspozytor', 'Serwisant', 'Redaktor']);
    expect(new Set(first.map((i) => i.token)).size).toBe(4);

    await pool.query(`UPDATE staff SET password_hash = 'x' WHERE email = $1`, ['serwisant@demo.hulajnogi.local']);
    const second = await demoInvitations(pool);
    expect(second.map((i) => i.role)).toEqual(['Administrator', 'Dyspozytor', 'Redaktor']);

    const { rows } = await pool.query<{ token_hash: string; open: boolean }>(
      `SELECT i.token_hash, i.accepted_at IS NULL AND i.revoked_at IS NULL AS open
         FROM staff_invitations i JOIN staff s ON s.id = i.staff_id WHERE s.email = $1`,
      [DEMO_ADMIN.email],
    );
    const state = new Map(rows.map((r) => [r.token_hash, r.open]));
    expect(state.get(hashToken(first[0]!.token))).toBe(false);
    expect(state.get(hashToken(second[0]!.token))).toBe(true);
  });

  it('klient pokazowy ma zgody na obowiązujące dokumenty, potwierdzenie wieku i saldo; drugie wywołanie nic nie zmienia', async () => {
    const customer = await createDemoCustomer(pool);
    expect(customer).toMatchObject({ created: true, balance: DEMO_CUSTOMER.balance });

    const consents = await pool.query<{ type: string; page: boolean }>(
      `SELECT type, page_version_id IS NOT NULL AS page FROM consents WHERE user_id = $1 ORDER BY type`,
      [customer.id],
    );
    expect(consents.rows).toEqual([
      { type: 'TERMS', page: true },
      { type: 'PRIVACY', page: true },
      { type: 'AGE', page: false },
    ]);

    const again = await createDemoCustomer(pool);
    expect(again).toEqual({ id: customer.id, created: false, balance: DEMO_CUSTOMER.balance });
    const ledger = await pool.query<{ n: string }>('SELECT count(*) AS n FROM wallet_ledger WHERE user_id = $1', [
      customer.id,
    ]);
    expect(Number(ledger.rows[0]!.n)).toBe(1);
  });
});
