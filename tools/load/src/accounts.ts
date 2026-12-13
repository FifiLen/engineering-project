/**
 * Konta pomiarowe z `load:prepare` (ADR 0077) w `tools/load/.state/accounts.json`: klienci i operator z sesjami
 * w bazie pomiarowej oraz hulajnoga pomiarowa do Q7. Tokeny powstają przy uruchomieniu i odnawiają się co 10 min.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LoadRefusedError, stateDir } from './env.js';
import { signToken } from './tokens.js';

export interface LoadAccounts {
  database: string;
  createdAt: string;
  customers: { userId: string; sessionId: string; phone: string }[];
  staff: { staffId: string; sessionId: string };
  /** Operatorzy pomiarowi do Q6 (pierwszy to `staff`); limit ogólny liczy się na tożsamość (ADR 0079). */
  operators?: { staffId: string; sessionId: string }[];
  /** Hulajnoga spoza floty symulatora (najwyższy numer), którą udaje proces pomiarowy Q7. */
  probe: { id: string; number: number };
}

const path = join(stateDir, 'accounts.json');

export function saveAccounts(accounts: LoadAccounts): void {
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(path, `${JSON.stringify(accounts, null, 2)}\n`);
}

export function loadAccounts(database: string): LoadAccounts {
  if (!existsSync(path)) throw new LoadRefusedError('Brak kont pomiarowych: uruchom najpierw pnpm load:prepare.');
  const accounts = JSON.parse(readFileSync(path, 'utf8')) as LoadAccounts;
  if (accounts.database !== database) {
    throw new LoadRefusedError(
      `Konta pomiarowe są z bazy „${accounts.database}”, a DATABASE_URL wskazuje „${database}”.`,
    );
  }
  return accounts;
}

const REFRESH_MS = 10 * 60 * 1000;

/** Token odnawiany po 10 min (token dostępu żyje 15 min). */
export function tokenSource(claims: { sub: string; typ: 'customer' | 'staff'; sid: string }): () => string {
  let token = signToken(claims);
  let signedAt = Date.now();
  return () => {
    if (Date.now() - signedAt > REFRESH_MS) {
      token = signToken(claims);
      signedAt = Date.now();
    }
    return token;
  };
}

export const customerTokens = (accounts: LoadAccounts) =>
  accounts.customers.map((c) => tokenSource({ sub: c.userId, typ: 'customer', sid: c.sessionId }));

export const staffToken = (accounts: LoadAccounts) =>
  tokenSource({ sub: accounts.staff.staffId, typ: 'staff', sid: accounts.staff.sessionId });

/** Tokeny wszystkich operatorów pomiarowych; konta sprzed ADR 0079 mają tylko jednego. */
export const operatorTokens = (accounts: LoadAccounts) =>
  (accounts.operators ?? [accounts.staff]).map((o) => tokenSource({ sub: o.staffId, typ: 'staff', sid: o.sessionId }));
