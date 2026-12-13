import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { SESSION_POLICY } from '@hulajnogi/core';
import { runMigrations, seedDatabase, type PlacesFile } from '@hulajnogi/db';
import type { ClientToServerEvents, CustomerSession, ServerToClientEvents, SessionEndReason } from '@hulajnogi/shared';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Pool } from 'pg';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JWT } from '../src/auth/auth.tokens.js';
import type { JwtCodec } from '../src/auth/crypto/jwt.js';
import { LoggingSmsGateway } from '../src/auth/sms.gateway.js';
import { createApp } from '../src/bootstrap.js';
import { loadConfig } from '../src/config.js';
import { appDatabaseUrl, asStaff, staffToken } from './helpers.js';

/**
 * Sesja operatora przy każdym żądaniu i gniazda Socket.IO po końcu sesji (ADR 0080, S8): unieważnienie, dezaktywacja,
 * zmiana ról, blokada klienta i zegar tokenu. Przepływ logowania z rotacją tokenu jest w `auth.e2e.test.ts`.
 */
const adminUrl = process.env.DATABASE_URL;
const dbName = `hulajnogi_session_api_${randomUUID().slice(0, 8)}`;

const places: PlacesFile = {
  city: 'Test',
  note: '',
  serviceArea: { code: 'AREA-TEST', name: 'Obszar testowy', centerPlace: 'P-01', radiusM: 1000 },
  places: [{ code: 'P-01', name: 'Centrum', query: '', type: 'PARKING', radiusM: 100, lat: 50.0, lon: 18.5 }],
};

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface Connection {
  socket: ClientSocket;
  /** Powody z `session.ended` w kolejności nadejścia. */
  reasons: SessionEndReason[];
  /** Powód rozłączenia po stronie klienta (`io server disconnect`, gdy rozłączył serwer). */
  closed: Promise<string>;
}

const sidOf = (token: string): string =>
  (JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString('utf8')) as { sid: string }).sid;

const within = <T>(promise: Promise<T>, ms = 3000): Promise<T> =>
  Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`brak zdarzenia w ${ms} ms`)), ms))]);

describe.skipIf(!adminUrl)('API: sesja operatora przy każdym żądaniu i Socket.IO po końcu sesji (ADR 0080)', () => {
  let admin: Pool;
  let pool: Pool;
  let app: NestFastifyApplication;
  let url: string;
  let adminApi: ReturnType<typeof asStaff>;
  const sockets: ClientSocket[] = [];

  async function newStaff(role = 'Dyspozytor'): Promise<string> {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO staff (email, name, password_hash) VALUES ($1, 'Operator testowy', 'x') RETURNING id`,
      [`${randomUUID().slice(0, 8)}@test.local`],
    );
    await pool.query(`INSERT INTO staff_roles (staff_id, role_id) SELECT $1, id FROM roles WHERE name = $2`, [rows[0]!.id, role]);
    return rows[0]!.id;
  }

  const version = async (table: 'staff' | 'users', id: string) =>
    (await pool.query<{ version: number }>(`SELECT version FROM ${table} WHERE id = $1`, [id])).rows[0]!.version;

  /** Połączenie z tokenem; czeka na `connect` (serwer może zaraz potem rozłączyć gniazdo bez ważnej sesji). */
  async function connect(token: string): Promise<Connection> {
    const socket: ClientSocket = io(url, { transports: ['websocket'], auth: { token }, reconnection: false });
    sockets.push(socket);
    const reasons: SessionEndReason[] = [];
    socket.on('session.ended', (event) => reasons.push(event.reason));
    const closed = new Promise<string>((resolve) => socket.on('disconnect', (reason) => resolve(reason)));
    await within(new Promise<void>((resolve) => socket.once('connect', () => resolve())));
    return { socket, reasons, closed };
  }

  /** Gniazdo z ważną sesją dołącza do pokoju floty; odrzucone gniazdo serwer rozłącza. */
  async function liveStaffSocket(token: string): Promise<Connection> {
    const connection = await connect(token);
    expect(await within(connection.socket.emitWithAck('fleet.subscribe'))).toEqual({ ok: true });
    return connection;
  }

  async function customer(phone: string): Promise<{ id: string; token: string }> {
    await app.inject({ method: 'POST', url: '/auth/otp', payload: { phone } });
    const sent = app.get(LoggingSmsGateway).sent.filter((m) => m.phone === phone).at(-1)!;
    const code = /(\d{6})/.exec(sent.text)![1]!;
    const session = (
      await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, code } })
    ).json<CustomerSession>();
    const { rows } = await pool.query<{ id: string }>(`SELECT id FROM users WHERE phone = $1`, [phone]);
    return { id: rows[0]!.id, token: session.accessToken };
  }

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const dbUrl = new URL(adminUrl!);
    dbUrl.pathname = `/${dbName}`;
    pool = new Pool({ connectionString: dbUrl.toString() });
    pool.on('error', () => undefined);
    await runMigrations(pool);
    await seedDatabase(pool, {
      places,
      fleetSize: 1,
      admin: { email: 'a@test.local', name: 'A', passwordHash: 'x' },
      staff: [],
      documents: [],
    });
    app = await createApp(
      loadConfig({
        NODE_ENV: 'test',
        DATABASE_URL: dbUrl.toString(),
        API_DATABASE_URL: appDatabaseUrl(dbUrl),
        MQTT_ENABLED: 'false',
        JOBS_ENABLED: 'false',
      }),
      { logger: false },
    );
    await app.listen({ port: 0, host: '127.0.0.1' });
    url = await app.getUrl();
    const adminId = (await pool.query<{ id: string }>(`SELECT id FROM staff WHERE email = 'a@test.local'`)).rows[0]!.id;
    adminApi = asStaff(app, await staffToken(app, adminId));
  });

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    await app?.close();
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });

  it('unieważnienie jednej sesji z listy odcina od razu jej token i gniazda; druga sesja operatora działa', async () => {
    const id = await newStaff();
    const [first, second] = [await staffToken(app, id), await staffToken(app, id)];
    // Pamięć stanu sesji (10 s) jest już wypełniona: unieważnienie musi ją wyczyścić.
    expect((await asStaff(app, first)({ method: 'GET', url: '/admin/scooters' })).statusCode).toBe(200);
    const a = await liveStaffSocket(first);
    const b = await liveStaffSocket(second);

    const { rows } = await pool.query<{ family_id: string }>(`SELECT family_id FROM staff_sessions WHERE id = $1`, [sidOf(first)]);
    const revoke = await adminApi({ method: 'POST', url: `/admin/staff-sessions/${rows[0]!.family_id}/revoke`, payload: {} });
    expect(revoke.statusCode).toBe(200);

    expect(await within(a.closed)).toBe('io server disconnect');
    expect(a.reasons).toEqual(['session_revoked']);
    const denied = await asStaff(app, first)({ method: 'GET', url: '/admin/scooters' });
    expect(denied.statusCode).toBe(401);
    expect(denied.json()).toEqual({ code: 'SESSION_REVOKED', message: 'SESSION_REVOKED' });

    expect(b.socket.connected).toBe(true);
    expect((await asStaff(app, second)({ method: 'GET', url: '/admin/scooters' })).statusCode).toBe(200);

    // Ten sam token nie otworzy nowego gniazda.
    const again = await connect(first);
    expect(await within(again.closed)).toBe('io server disconnect');
  });

  it('„Unieważnij sesje” i reset TOTP kończą wszystkie sesje operatora, także gniazda', async () => {
    for (const path of ['sessions/revoke', 'totp-reset'] as const) {
      const id = await newStaff();
      const token = await staffToken(app, id);
      const live = await liveStaffSocket(token);
      const payload = path === 'totp-reset' ? { version: await version('staff', id) } : {};
      expect((await adminApi({ method: 'POST', url: `/admin/staff/${id}/${path}`, payload })).statusCode).toBeLessThan(300);
      expect(await within(live.closed)).toBe('io server disconnect');
      expect(live.reasons).toEqual(['session_revoked']);
      expect((await asStaff(app, token)({ method: 'GET', url: '/admin/auth/me' })).json()).toMatchObject({ code: 'SESSION_REVOKED' });
    }
  });

  it('dezaktywacja rozłącza gniazda z account_inactive, a token przestaje działać', async () => {
    const id = await newStaff();
    const token = await staffToken(app, id);
    const live = await liveStaffSocket(token);
    const res = await adminApi({ method: 'DELETE', url: `/admin/staff/${id}?version=${await version('staff', id)}` });
    expect(res.statusCode).toBe(200);
    expect(await within(live.closed)).toBe('io server disconnect');
    expect(live.reasons).toEqual(['account_inactive']);
    expect((await asStaff(app, token)({ method: 'GET', url: '/admin/scooters' })).statusCode).toBe(401);
  });

  it('zmiana ról operatora i odebranie uprawnienia roli rozłączają gniazda z permissions_changed; sesja zostaje', async () => {
    const id = await newStaff();
    const token = await staffToken(app, id);
    const live = await liveStaffSocket(token);
    const redactor = (await pool.query<{ id: string }>(`SELECT id FROM roles WHERE name = 'Redaktor'`)).rows[0]!.id;
    const patch = await adminApi({
      method: 'PATCH',
      url: `/admin/staff/${id}`,
      payload: { version: await version('staff', id), roleIds: [redactor] },
    });
    expect(patch.statusCode).toBe(200);
    expect(await within(live.closed)).toBe('io server disconnect');
    expect(live.reasons).toEqual(['permissions_changed']);
    // Sesja jest ważna: po ponownym połączeniu pokój floty wymaga uprawnienia, którego Redaktor nie ma.
    const reconnected = await connect(token);
    expect(await within(reconnected.socket.emitWithAck('fleet.subscribe'))).toEqual({ ok: false, code: 'FORBIDDEN' });
    reconnected.socket.disconnect();

    const role = await adminApi({ method: 'POST', url: '/admin/roles', payload: { name: 'Podgląd floty', permissions: ['scooters.read'] } });
    expect(role.statusCode).toBe(201);
    const { id: roleId, version: roleVersion } = role.json<{ id: string; version: number }>();
    const viewer = await newStaff('Redaktor');
    await pool.query(`INSERT INTO staff_roles (staff_id, role_id) VALUES ($1, $2)`, [viewer, roleId]);
    const viewerSocket = await liveStaffSocket(await staffToken(app, viewer));
    const narrowed = await adminApi({ method: 'PATCH', url: `/admin/roles/${roleId}`, payload: { version: roleVersion, permissions: [] } });
    expect(narrowed.statusCode).toBe(200);
    expect(await within(viewerSocket.closed)).toBe('io server disconnect');
    expect(viewerSocket.reasons).toEqual(['permissions_changed']);
  });

  it('gniazdo nie żyje dłużej niż token: po exp serwer rozłącza je z token_expired', async () => {
    const id = await newStaff();
    const sid = sidOf(await staffToken(app, id));
    const short = app.get<JwtCodec>(JWT).sign({ sub: id, typ: 'staff', sid }, 2, new Date());
    const live = await liveStaffSocket(short);
    expect(await within(live.closed, 4000)).toBe('io server disconnect');
    expect(live.reasons).toEqual(['token_expired']);
  });

  it('token operatora z nieistniejącą sesją nie otwiera panelu ani gniazda', async () => {
    const id = await newStaff();
    const forged = app.get<JwtCodec>(JWT).sign({ sub: id, typ: 'staff', sid: randomUUID() }, SESSION_POLICY.accessTokenSeconds, new Date());
    expect((await asStaff(app, forged)({ method: 'GET', url: '/admin/scooters' })).json()).toMatchObject({ code: 'SESSION_REVOKED' });
    expect(await within((await connect(forged)).closed)).toBe('io server disconnect');
    // Sesja innego operatora też nie wystarczy.
    const foreign = app.get<JwtCodec>(JWT).sign(
      { sub: id, typ: 'staff', sid: sidOf(await staffToken(app, await newStaff())) },
      SESSION_POLICY.accessTokenSeconds,
      new Date(),
    );
    expect((await asStaff(app, foreign)({ method: 'GET', url: '/admin/scooters' })).statusCode).toBe(401);
  });

  it('klient: blokada rozłącza gniazdo z account_blocked i odrzuca ponowne połączenie; REST klienta bez zmian', async () => {
    const { id, token } = await customer('+48500600700');
    const live = await connect(token);
    // Gniazdo z ważną sesją zostaje połączone (pokój `user:{id}`).
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(live.socket.connected).toBe(true);

    const block = await adminApi({
      method: 'POST',
      url: `/admin/users/${id}/block`,
      payload: { version: await version('users', id), reason: 'TERMS_VIOLATION' },
    });
    expect(block.statusCode).toBe(200);
    expect(await within(live.closed)).toBe('io server disconnect');
    expect(live.reasons).toEqual(['account_blocked']);
    expect(await within((await connect(token)).closed)).toBe('io server disconnect');

    const forged = app.get<JwtCodec>(JWT).sign({ sub: id, typ: 'customer', sid: randomUUID() }, 900, new Date());
    expect(await within((await connect(forged)).closed)).toBe('io server disconnect');
  });
});
