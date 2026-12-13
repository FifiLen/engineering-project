import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { SESSION_POLICY } from '@hulajnogi/core';
import type { InjectOptions } from 'fastify';
import { JWT } from '../src/auth/auth.tokens.js';
import type { JwtCodec } from '../src/auth/crypto/jwt.js';

/**
 * Token dostępowy operatora podpisany kluczem aplikacji. Strażnik sprawdza podpis, ważność i uprawnienia
 * z bazy (ADR 0035), więc testy modułów panelu nie muszą przechodzić całego logowania z TOTP; sam
 * przepływ logowania sprawdza `auth.e2e.test.ts`.
 */
/**
 * Adres bazy testowej dla API z rolą aplikacji (ADR 0083): właściciel z `role=hulajnogi_app` w parametrze `options`,
 * więc testy działają na uprawnieniach aplikacji bez hasła roli, a brak uprawnienia kończy test błędem.
 */
export function appDatabaseUrl(databaseUrl: string | URL): string {
  const url = new URL(databaseUrl.toString());
  url.searchParams.set('options', '-c role=hulajnogi_app');
  return url.toString();
}

export function staffToken(app: NestFastifyApplication, staffId: string): string {
  return app
    .get<JwtCodec>(JWT)
    .sign({ sub: staffId, typ: 'staff', sid: randomUUID() }, SESSION_POLICY.accessTokenSeconds, new Date());
}

/** `app.inject` z nagłówkiem `Authorization` operatora. */
export function asStaff(app: NestFastifyApplication, token: string) {
  return (options: InjectOptions) =>
    app.inject({ ...options, headers: { ...options.headers, authorization: `Bearer ${token}` } });
}

/**
 * Saldo klienta do testów przejazdu (minimalne saldo z cennika, ADR 0049): wpis `ADJUSTMENT` przez procedurę
 * księgi, tak jak korekta w panelu, bez przechodzenia przez operatora płatności.
 */
export async function fundWallet(
  pool: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  userId: string,
  amount = 10_000,
) {
  await pool.query(`CALL sp_wallet_post($1, 'ADJUSTMENT', $2, NULL, NULL, NULL, NULL, 'GOODWILL', NULL, NULL, NULL)`, [
    userId,
    amount,
  ]);
}
