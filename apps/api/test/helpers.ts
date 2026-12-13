import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { SESSION_POLICY } from '@hulajnogi/core';
import { scooterIdFromTopic } from '@hulajnogi/shared';
import type { InjectOptions } from 'fastify';
import { type Database, DrizzleStaffSessionRepository } from '@hulajnogi/db';
import { JWT } from '../src/auth/auth.tokens.js';
import { DB } from '../src/database/database.module.js';
import { CommandsService } from '../src/fleet/commands.service.js';
import { MqttService } from '../src/mqtt/mqtt.service.js';
import type { JwtCodec } from '../src/auth/crypto/jwt.js';

/**
 * Adres bazy testowej dla API z rolą aplikacji (ADR 0083): właściciel z `role=hulajnogi_app` w parametrze `options`,
 * więc testy działają na uprawnieniach aplikacji bez hasła roli, a brak uprawnienia kończy test błędem.
 */
export function appDatabaseUrl(databaseUrl: string | URL): string {
  const url = new URL(databaseUrl.toString());
  url.searchParams.set('options', '-c role=hulajnogi_app');
  return url.toString();
}

/**
 * Token dostępowy operatora podpisany kluczem aplikacji z prawdziwą sesją w bazie: strażnik sprawdza podpis, sesję
 * (ADR 0080) i uprawnienia, więc testy modułów panelu nie muszą przechodzić całego logowania z TOTP; sam przepływ
 * logowania sprawdza `auth.e2e.test.ts`.
 */
export async function staffToken(app: NestFastifyApplication, staffId: string): Promise<string> {
  const session = await new DrizzleStaffSessionRepository(app.get<Database>(DB)).create({
    ownerId: staffId,
    tokenHash: `test:${randomUUID()}`,
    expiresAt: new Date(Date.now() + 12 * 3600_000),
    device: 'vitest',
  });
  return app
    .get<JwtCodec>(JWT)
    .sign({ sub: staffId, typ: 'staff', sid: session.id }, SESSION_POLICY.accessTokenSeconds, new Date());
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

/**
 * Potwierdzenie komendy z tematu hulajnogi, do której API ją wysłało (`scooters/{numer}/ack`): API odrzuca
 * potwierdzenie z cudzego tematu (ADR 0078), więc numer bierzemy z opublikowanej komendy.
 */
export function ackCommand(
  app: NestFastifyApplication,
  commandId: string,
  ack: { ok?: boolean; reason?: string; ts?: string } = {},
): Promise<void> {
  const sent = app
    .get(MqttService)
    .published.find((p) => (p.payload as { commandId?: unknown }).commandId === commandId);
  const number = sent ? scooterIdFromTopic(sent.topic) : null;
  if (!number) throw new Error(`Brak opublikowanej komendy ${commandId}`);
  const body = { commandId, ok: ack.ok ?? true, reason: ack.reason, ts: ack.ts ?? new Date().toISOString() };
  return app.get(CommandsService).handleAck(Number(number), Buffer.from(JSON.stringify(body)));
}
