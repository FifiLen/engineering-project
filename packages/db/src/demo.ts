import type { Pool } from 'pg';
import { inviteExistingStaff } from './bootstrap.js';
import type { SeedStaff } from './seed.js';

/**
 * Baza demonstracyjna na obronę (ADR 0082): nazwa, konta operatorów w czterech rolach i klient pokazowy. Polecenie
 * `pnpm demo:prepare` (`cli/demo-prepare.ts`) składa z tego bazę po migracjach, danych startowych i generatorze.
 */
export const DEMO_DATABASE = 'hulajnogi_demo';

export class DemoRefusedError extends Error {}

/** Administrator demonstracyjny (seed zakłada go jako `admin`, z rolą systemową). */
export const DEMO_ADMIN = { email: 'administrator@demo.hulajnogi.local', name: 'Katarzyna Wójcik' } as const;

/** Pozostali operatorzy demonstracyjni: po jednym na rolę z panelu (Redaktor z migracji 0011). */
export const DEMO_STAFF: readonly SeedStaff[] = [
  { email: 'dyspozytor@demo.hulajnogi.local', name: 'Marta Wiśniewska', role: 'Dyspozytor' },
  { email: 'serwisant@demo.hulajnogi.local', name: 'Tomasz Nowak', role: 'Serwisant' },
  { email: 'redaktor@demo.hulajnogi.local', name: 'Joanna Lis', role: 'Redaktor' },
];

/**
 * Klient pokazowy: numer spoza zakresu komórkowego (+48 1…) i spoza prefiksu generatora (`+48100`), więc nie należy
 * do nikogo i nie miesza się z klientami z historii. Kod SMS jest w logu API w trybie deweloperskim.
 */
export const DEMO_CUSTOMER = {
  phone: '+48199000001',
  name: 'Aleksandra Nowicka',
  /** Saldo startowe w groszach: kilka przejazdów powyżej minimalnego salda cennika. */
  balance: 5000,
} as const;

/**
 * Nazwa bazy demonstracyjnej: kończy się na `_demo` i nie jest bazą roboczą z `DATABASE_URL`, więc `--force`
 * nie usunie bazy, na której autor pracuje.
 */
export function demoDatabaseName(name: string, workingDatabase: string): string {
  if (!/^[a-z][a-z0-9_]*_demo$/.test(name)) {
    throw new DemoRefusedError(
      `Nazwa bazy demonstracyjnej musi kończyć się na „_demo” (małe litery, cyfry, _): ${name}.`,
    );
  }
  if (name === workingDatabase) {
    throw new DemoRefusedError(`Baza ${name} to baza z DATABASE_URL; baza demonstracyjna musi być osobna.`);
  }
  return name;
}

export interface DemoCustomer {
  id: string;
  created: boolean;
  balance: number;
}

/**
 * Klient pokazowy ze zgodami na obowiązujące wersje regulaminu i polityki prywatności, potwierdzeniem wieku i saldem
 * przez `sp_wallet_post` (korekta `GOODWILL`, jak saldo kont pomiarowych). Istniejące konto zostaje bez zmian.
 */
export async function createDemoCustomer(pool: Pool): Promise<DemoCustomer> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO users (phone, name) VALUES ($1, $2) ON CONFLICT (phone) DO NOTHING RETURNING id`,
      [DEMO_CUSTOMER.phone, DEMO_CUSTOMER.name],
    );
    let id = inserted.rows[0]?.id;
    const created = id !== undefined;
    if (created) {
      const documents = await client.query<{ consent_type: string; version_id: string; version_no: number }>(
        `SELECT consent_type, version_id, version_no FROM v_current_documents
          WHERE consent_type IN ('TERMS', 'PRIVACY') ORDER BY consent_type`,
      );
      if (documents.rowCount !== 2) {
        throw new DemoRefusedError('Brak obowiązującego regulaminu albo polityki prywatności (dane startowe).');
      }
      for (const doc of documents.rows) {
        await client.query(
          `INSERT INTO consents (user_id, type, document_version, page_version_id, source)
           VALUES ($1, $2, $3, $4, 'REGISTRATION')`,
          [id, doc.consent_type, String(doc.version_no), doc.version_id],
        );
      }
      await client.query(
        `INSERT INTO consents (user_id, type, document_version, source) VALUES ($1, 'AGE', '1', 'REGISTRATION')`,
        [id],
      );
      await client.query(
        `CALL sp_wallet_post($1, 'ADJUSTMENT', $2, NULL, NULL, NULL, NULL, 'GOODWILL', NULL, NULL, NULL)`,
        [id, DEMO_CUSTOMER.balance],
      );
    } else {
      id = (await client.query<{ id: string }>('SELECT id FROM users WHERE phone = $1', [DEMO_CUSTOMER.phone])).rows[0]!
        .id;
    }
    const wallet = await client.query<{ balance: string }>('SELECT balance FROM wallets WHERE user_id = $1', [id]);
    await client.query('COMMIT');
    return { id: id!, created, balance: Number(wallet.rows[0]?.balance ?? 0) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export interface DemoInvitation {
  email: string;
  name: string;
  role: string;
  token: string;
  expiresAt: Date;
}

/**
 * Linki aktywacji kont demonstracyjnych, które jeszcze nie mają hasła (ADR 0084): ta sama droga co
 * `db:staff:create`. Konta aktywne i nieistniejące pomija; poprzednie zaproszenie konta traci ważność.
 */
export async function demoInvitations(pool: Pool, now = new Date()): Promise<DemoInvitation[]> {
  const accounts = [{ ...DEMO_ADMIN, role: 'Administrator' }, ...DEMO_STAFF];
  const pending = await pool.query<{ email: string }>(
    `SELECT email FROM staff WHERE email = ANY($1) AND password_hash IS NULL AND active`,
    [accounts.map((a) => a.email)],
  );
  const waiting = new Set(pending.rows.map((r) => r.email));
  const out: DemoInvitation[] = [];
  for (const account of accounts) {
    if (!waiting.has(account.email)) continue;
    const invitation = await inviteExistingStaff(pool, account.email, now);
    out.push({ ...account, token: invitation.token, expiresAt: invitation.expiresAt });
  }
  return out;
}
