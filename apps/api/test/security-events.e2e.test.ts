import 'reflect-metadata';
import { createCipheriv, randomBytes, randomUUID } from 'node:crypto';
import * as core from '@hulajnogi/core';
import { inviteAdministrator, runMigrations, seedDatabase, type PlacesFile } from '@hulajnogi/db';
import * as shared from '@hulajnogi/shared';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { totpCode } from '../src/auth/crypto/totp.js';
import { LoggingSmsGateway } from '../src/auth/sms.gateway.js';
import { createApp } from '../src/bootstrap.js';
import { CONFIG, loadConfig, type AppConfig } from '../src/config.js';
import { appDatabaseUrl, asStaff, staffToken } from './helpers.js';

/**
 * Zdarzenia bezpieczeństwa w dzienniku audytu (ADR 0086, S15): nieudane logowanie, blokada, ponowne użycie tokenu,
 * wyczerpane próby kodu SMS, wylogowanie, grupa pulpitu i filtr dziennika; token zaproszenia w treści (S14) i
 * sekret TOTP w formacie v2 (S29).
 */
const adminUrl = process.env.DATABASE_URL;
const dbName = `hulajnogi_security_api_${randomUUID().slice(0, 8)}`;
const PANEL = 'http://localhost:3002';
const PASSWORD = 'zielony-tramwaj-rybnik';

const places: PlacesFile = {
  city: 'Test',
  note: '',
  serviceArea: { code: 'AREA-TEST', name: 'Obszar testowy', centerPlace: 'P-01', radiusM: 1000 },
  places: [{ code: 'P-01', name: 'Centrum', query: '', type: 'PARKING', radiusM: 100, lat: 50.0, lon: 18.5 }],
};

interface Entry {
  actor: string;
  staff_id: string | null;
  entity_id: string | null;
  data: Record<string, unknown>;
}

describe.skipIf(!adminUrl)('API: zdarzenia bezpieczeństwa (ADR 0086)', () => {
  let admin: Pool;
  let pool: Pool;
  let app: NestFastifyApplication;
  const step = () => core.totpStep(new Date());
  const entries = async (action: string) =>
    (
      await pool.query<Entry>(
        `SELECT actor, staff_id, entity_id, data FROM audit_log WHERE action = $1 ORDER BY created_at, id`,
        [action],
      )
    ).rows;
  const staffId = async (email: string) =>
    (await pool.query<{ id: string }>('SELECT id FROM staff WHERE email = $1', [email])).rows[0]!.id;
  const cookieOf = (res: { cookies: Array<{ name: string; value: string }> }) =>
    res.cookies.find((c) => c.name === shared.STAFF_REFRESH_COOKIE)!;
  const lastCode = (phone: string) =>
    /(\d{6})/.exec(
      app
        .get(LoggingSmsGateway)
        .sent.filter((m) => m.phone === phone)
        .at(-1)!.text,
    )![1]!;

  /** Konto operatora z zaproszenia: hasło, konfiguracja TOTP (krok bieżący) i sesja w ciasteczku. */
  async function onboard(email: string) {
    const { token } = await inviteAdministrator(pool, { email, name: 'Konto testowe' });
    const accepted = await app.inject({
      method: 'POST',
      url: '/admin/auth/invitations/accept',
      payload: { token, name: 'Konto testowe', password: PASSWORD },
    });
    const loginStep = accepted.json<shared.StaffLoginStep>();
    const secret = loginStep.totpSetup!.secret;
    const session = await app.inject({
      method: 'POST',
      url: '/admin/auth/totp',
      payload: { mfaToken: loginStep.mfaToken, code: totpCode(secret, step()) },
    });
    expect(session.statusCode).toBe(200);
    return { id: await staffId(email), secret, cookie: cookieOf(session) };
  }

  const login = (email: string, password = PASSWORD) =>
    app.inject({ method: 'POST', url: '/admin/auth/login', payload: { email, password, remember: false } });

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${dbName}`;
    pool = new Pool({ connectionString: url.toString() });
    pool.on('error', () => undefined);
    await runMigrations(pool);
    await seedDatabase(pool, {
      places,
      fleetSize: 1,
      admin: { email: 'a@test.local', name: 'A', passwordHash: 'x' },
      staff: [{ email: 'd@test.local', name: 'D', role: 'Dyspozytor', passwordHash: 'x' }],
      documents: [],
    });
    app = await createApp(
      loadConfig({
        NODE_ENV: 'test',
        DATABASE_URL: url.toString(),
        API_DATABASE_URL: appDatabaseUrl(url),
        MQTT_ENABLED: 'false',
        JOBS_ENABLED: 'false',
      }),
      { logger: false },
    );
    await app.listen({ port: 0, host: '127.0.0.1' });
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });

  it('zaproszenie tylko z tokenem w treści; stare trasy z tokenem w adresie nie istnieją', async () => {
    const { token } = await inviteAdministrator(pool, { email: 'zaproszenie@test.local', name: 'Z' });
    const view = await app.inject({ method: 'POST', url: '/admin/auth/invitations/inspect', payload: { token } });
    expect(view.json()).toMatchObject({ email: 'zaproszenie@test.local' });
    expect((await app.inject({ method: 'GET', url: `/admin/auth/invitations/${token}` })).statusCode).toBe(404);
    const oldAccept = await app.inject({
      method: 'POST',
      url: `/admin/auth/invitations/${token}/accept`,
      payload: { name: 'Z', password: PASSWORD },
    });
    expect(oldAccept.statusCode).toBe(404);
    const malformed = await app.inject({
      method: 'POST',
      url: '/admin/auth/invitations/inspect',
      payload: { token: 'x' },
    });
    expect(malformed.statusCode).toBe(400);
  });

  it('nieudane logowanie na nieistniejące konto: wpis systemu bez adresu e-mail', async () => {
    expect((await login('nieznany-operator@test.local')).statusCode).toBe(401);
    const [entry] = await entries('staff.sign_in_failed');
    expect(entry).toMatchObject({ actor: 'SYSTEM', staff_id: null, entity_id: null, data: { step: 'password' } });
    expect(entry!.data.ip).toEqual(expect.any(String));
    expect(JSON.stringify(entry!.data)).not.toContain('nieznany-operator');
  });

  it('błędne hasło: wpisy z numerem próby, po piątej blokada konta', async () => {
    const { id } = await onboard('blokada@test.local');
    for (let i = 0; i < core.STAFF_LOGIN_POLICY.maxFailedAttempts; i++) {
      await login('blokada@test.local', 'zle-haslo-operatora');
    }
    const failed = (await entries('staff.sign_in_failed')).filter((e) => e.entity_id === id);
    expect(failed.map((e) => e.data.attempt)).toEqual([1, 2, 3, 4, 5]);
    expect(failed[0]).toMatchObject({ actor: 'SYSTEM', data: { staffId: id, step: 'password' } });
    const locked = await entries('staff.locked');
    expect(locked).toHaveLength(1);
    expect(locked[0]).toMatchObject({ actor: 'SYSTEM', entity_id: id, data: { staffId: id } });
    expect(locked[0]!.data.lockedUntil).toEqual(expect.any(String));
  });

  it('błędny kod TOTP, ponowne użycie tokenu odświeżającego i wylogowanie', async () => {
    const { id, secret, cookie } = await onboard('sesja@test.local');
    const refreshed = await app.inject({
      method: 'POST',
      url: '/admin/auth/refresh',
      headers: { origin: PANEL },
      cookies: { [cookie.name]: cookie.value },
    });
    expect(refreshed.statusCode).toBe(200);
    // Poza okienkiem tolerancji rotacji (dwie karty panelu): użycie zastąpionego tokenu to sygnał kradzieży.
    await pool.query(
      `UPDATE staff_sessions SET revoked_at = revoked_at - interval '1 hour' WHERE staff_id = $1 AND replaced_by IS NOT NULL`,
      [id],
    );
    const reuse = await app.inject({
      method: 'POST',
      url: '/admin/auth/refresh',
      headers: { origin: PANEL },
      cookies: { [cookie.name]: cookie.value },
    });
    expect(reuse.statusCode).toBe(401);
    const [reused] = await entries('session.reuse_detected');
    expect(reused).toMatchObject({ actor: 'SYSTEM', entity_id: id, data: { kind: 'staff', staffId: id } });
    expect(reused!.data.familyId).toEqual(expect.any(String));

    const { mfaToken } = (await login('sesja@test.local')).json<shared.StaffLoginStep>();
    const wrong = String((Number(totpCode(secret, step() + 1)) + 1) % 1_000_000).padStart(6, '0');
    await app.inject({ method: 'POST', url: '/admin/auth/totp', payload: { mfaToken, code: wrong } });
    const totpFailed = (await entries('staff.sign_in_failed')).filter((e) => e.entity_id === id);
    expect(totpFailed).toHaveLength(1);
    expect(totpFailed[0]).toMatchObject({ data: { step: 'totp', attempt: 1, reason: 'TOTP_INVALID' } });

    const ok = await app.inject({
      method: 'POST',
      url: '/admin/auth/totp',
      payload: { mfaToken, code: totpCode(secret, step() + 1) },
    });
    expect(ok.statusCode).toBe(200);
    const session = cookieOf(ok);
    const logout = () =>
      app.inject({
        method: 'POST',
        url: '/admin/auth/logout',
        headers: { origin: PANEL },
        cookies: { [session.name]: session.value },
      });
    expect((await logout()).statusCode).toBe(204);
    expect((await logout()).statusCode).toBe(204);
    // Drugie wylogowanie tą samą sesją nic nie zamyka, więc nie ma drugiego wpisu.
    const signedOut = await entries('staff.signed_out');
    expect(signedOut).toHaveLength(1);
    expect(signedOut[0]).toMatchObject({ actor: 'STAFF', staff_id: id, entity_id: id });
  });

  it('klient: wyczerpane próby kodu SMS z trzema ostatnimi cyframi numeru i ponowne użycie tokenu', async () => {
    const phone = '+48500700701';
    await app.inject({ method: 'POST', url: '/auth/otp', payload: { phone } });
    const good = lastCode(phone);
    for (let i = 1; i <= core.OTP_POLICY.maxAttempts; i++) {
      const code = String((Number(good) + i) % 1_000_000).padStart(6, '0');
      await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, code } });
    }
    const exhausted = await entries('customer.otp_exhausted');
    expect(exhausted).toHaveLength(1);
    expect(exhausted[0]).toMatchObject({ actor: 'SYSTEM', entity_id: null, data: { phoneLast3: '701' } });
    expect(JSON.stringify(exhausted[0]!.data)).not.toContain('500700701');

    const other = '+48500700702';
    await app.inject({ method: 'POST', url: '/auth/otp', payload: { phone: other } });
    const session = (
      await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone: other, code: lastCode(other) } })
    ).json<{ refreshToken: string }>();
    const refresh = () =>
      app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: session.refreshToken } });
    expect((await refresh()).statusCode).toBe(200);
    await pool.query(
      `UPDATE sessions SET revoked_at = revoked_at - interval '1 hour' WHERE replaced_by IS NOT NULL AND revoked_at > now() - interval '1 minute'`,
    );
    expect((await refresh()).statusCode).toBe(401);
    const customer = (await entries('session.reuse_detected')).find((e) => e.data.kind === 'customer');
    expect(customer).toMatchObject({ actor: 'SYSTEM', data: { kind: 'customer' } });
    expect(customer!.entity_id).toEqual(customer!.data.userId);
  });

  it('sekret TOTP w starym formacie v1 działa i po udanym logowaniu jest zapisany w v2 z AAD konta', async () => {
    const { id, secret } = await onboard('stary-totp@test.local');
    const key = Buffer.from(app.get<AppConfig>(CONFIG).TOTP_ENCRYPTION_KEY, 'base64');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    const legacy = [
      'v1',
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      data.toString('base64url'),
    ].join('.');
    await pool.query('UPDATE staff SET totp_secret_enc = $2 WHERE id = $1', [id, legacy]);

    const { mfaToken } = (await login('stary-totp@test.local')).json<shared.StaffLoginStep>();
    const ok = await app.inject({
      method: 'POST',
      url: '/admin/auth/totp',
      payload: { mfaToken, code: totpCode(secret, step() + 1) },
    });
    expect(ok.statusCode).toBe(200);
    const { rows } = await pool.query<{ totp_secret_enc: string }>('SELECT totp_secret_enc FROM staff WHERE id = $1', [
      id,
    ]);
    expect(rows[0]!.totp_secret_enc.startsWith('v2.')).toBe(true);

    // Szyfrogram v2 przeniesiony na inne konto się nie otwiera: logowanie tamtego konta kończy się błędem.
    const target = await onboard('cudzy-sekret@test.local');
    await pool.query('UPDATE staff SET totp_secret_enc = $2 WHERE id = $1', [target.id, rows[0]!.totp_secret_enc]);
    const { mfaToken: stolen } = (await login('cudzy-sekret@test.local')).json<shared.StaffLoginStep>();
    const refused = await app.inject({
      method: 'POST',
      url: '/admin/auth/totp',
      payload: { mfaToken: stolen, code: totpCode(secret, step() + 1) },
    });
    expect(refused.statusCode).toBeGreaterThanOrEqual(400);
  });

  it('pulpit: grupa zdarzeń tylko z audit.read, ponad progiem „wymaga uwagi”; filtr dziennika', async () => {
    const adminApi = asStaff(app, await staffToken(app, await staffId('a@test.local')));
    const dispatcherApi = asStaff(app, await staffToken(app, await staffId('d@test.local')));
    expect((await dispatcherApi({ method: 'GET', url: '/admin/dashboard/attention' })).json()).toMatchObject({
      securityEvents: null,
    });

    const count = async () =>
      Number(
        (
          await pool.query<{ n: string }>(
            `SELECT count(*) AS n FROM audit_log WHERE fn_audit_is_security(action) AND created_at > now() - interval '24 hours'`,
          )
        ).rows[0]!.n,
      );
    const before = (
      await adminApi({ method: 'GET', url: '/admin/dashboard/attention' })
    ).json<shared.DashboardAttention>();
    expect(before.securityEvents).toMatchObject({
      count: await count(),
      windowHours: core.SECURITY_EVENTS_WINDOW_HOURS,
      threshold: core.SECURITY_EVENTS_ATTENTION_THRESHOLD,
      needsAttention: false,
    });
    expect(before.securityEvents!.items.length).toBeGreaterThan(0);

    const missing = core.SECURITY_EVENTS_ATTENTION_THRESHOLD + 1 - (await count());
    await pool.query(
      `INSERT INTO audit_log (actor, action, entity_type, entity_id, data)
       SELECT 'SYSTEM', 'staff.sign_in_failed', 'staff', NULL, '{"step":"password"}'::jsonb FROM generate_series(1, $1)`,
      [Math.max(missing, 0)],
    );
    const after = (
      await adminApi({ method: 'GET', url: '/admin/dashboard/attention' })
    ).json<shared.DashboardAttention>();
    expect(after.securityEvents).toMatchObject({ needsAttention: true });

    const list = await adminApi({ method: 'GET', url: '/admin/audit-log?security=true&pageSize=100' });
    expect(list.statusCode).toBe(200);
    const items = list.json<{ items: shared.AuditLogListItem[]; total: number }>();
    expect(items.total).toBe(await count());
    expect(items.items.every((e) => e.security)).toBe(true);
    const others = await adminApi({ method: 'GET', url: '/admin/audit-log?security=false&pageSize=5' });
    expect(others.json<{ items: shared.AuditLogListItem[] }>().items.every((e) => !e.security)).toBe(true);
  });
});
