import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { runMigrations, seedDatabase, type PlacesFile } from '@hulajnogi/db';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Pool } from 'pg';
import { io } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LoggingSmsGateway } from '../src/auth/sms.gateway.js';
import { createApp } from '../src/bootstrap.js';
import { loadConfig } from '../src/config.js';
import { appDatabaseUrl, staffToken } from './helpers.js';

const adminUrl = process.env.DATABASE_URL;
const dbName = `hulajnogi_security_api_${randomUUID().slice(0, 8)}`;
const PANEL = 'http://localhost:3002';

const places: PlacesFile = {
  city: 'Test',
  note: '',
  serviceArea: { code: 'AREA-TEST', name: 'Obszar testowy', centerPlace: 'P-01', radiusM: 1000 },
  places: [{ code: 'P-01', name: 'Centrum', query: '', type: 'PARKING', radiusM: 100, lat: 50.0, lon: 18.5 }],
};

/**
 * Limity żądań, nagłówki, stan API i pochodzenie (ADR 0079; S6, S7, S17, S18). Jedyny plik testów API z włączonymi
 * limitami: każdy test ma własny adres (`remoteAddress`), bo limity liczą się na adres w pamięci instancji.
 */
describe.skipIf(!adminUrl)('API: limity żądań, nagłówki i pochodzenie (ADR 0079)', () => {
  let admin: Pool;
  let pool: Pool;
  let app: NestFastifyApplication;
  let adminToken: string;

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${dbName}`;
    pool = new Pool({ connectionString: url.toString() });
    // `DROP DATABASE … WITH (FORCE)` w `afterAll` może zerwać połączenie, które jeszcze się zamyka.
    pool.on('error', () => undefined);
    await runMigrations(pool);
    await seedDatabase(pool, { places, fleetSize: 1, admin: { email: 'a@test.local', name: 'A', passwordHash: 'x' } });
    app = await createApp(
      loadConfig({
        NODE_ENV: 'test',
        DATABASE_URL: url.toString(),
        API_DATABASE_URL: appDatabaseUrl(url),
        MQTT_ENABLED: 'false',
        JOBS_ENABLED: 'false',
        // Atrapa silnika wydruków jak w pozostałych testach API: `/admin/health` nie zależy od lokalnego Gotenberga
        // (w CI go nie ma).
        DOCUMENT_RENDERER: 'fake',
        RATE_LIMIT_ENABLED: 'true',
        RATE_LIMIT_PER_MIN: '20',
        RATE_LIMIT_AUTH_PER_MIN: '10',
      }),
      { logger: false },
    );
    await app.listen({ port: 0, host: '127.0.0.1' });
    const id = (await pool.query<{ id: string }>(`SELECT id FROM staff WHERE email = 'a@test.local'`)).rows[0]!.id;
    adminToken = await staffToken(app, id);
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });

  it('11. logowanie w minucie z jednego adresu: 429 RATE_LIMITED z Retry-After i nagłówkami CORS', async () => {
    const login = () =>
      app.inject({
        method: 'POST',
        url: '/admin/auth/login',
        remoteAddress: '10.0.0.1',
        headers: { origin: PANEL },
        payload: { email: 'nikt@test.local', password: 'złe-hasło-123' },
      });
    for (let i = 0; i < 10; i++) expect((await login()).statusCode).toBe(401);
    const limited = await login();
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({
      code: 'RATE_LIMITED',
      message: 'RATE_LIMITED',
      details: { reason: 'REQUESTS_PER_MINUTE', retryAfterSeconds: expect.any(Number) },
    });
    const retryAfter = Number(limited.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(limited.json().details.retryAfterSeconds).toBe(retryAfter);
    expect(limited.headers['access-control-allow-origin']).toBe(PANEL);
    // Inny adres ma własny limit.
    const other = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '10.0.0.2',
      payload: { email: 'nikt@test.local', password: 'złe-hasło-123' },
    });
    expect(other.statusCode).toBe(401);
  });

  it('limit ogólny liczy zalogowanych po tożsamości, a bez tokenu po adresie; webhook i /health bez limitu', async () => {
    const lookup = (remoteAddress: string, token?: string) =>
      app.inject({
        method: 'GET',
        url: '/zones/lookup?lat=50&lon=18.5',
        remoteAddress,
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
    for (let i = 0; i < 20; i++) expect((await lookup('10.0.1.1')).statusCode).toBe(200);
    expect((await lookup('10.0.1.1')).statusCode).toBe(429);
    // Ten sam adres z tokenem operatora: osobny licznik (operator za wspólnym adresem nie traci dostępu).
    expect((await lookup('10.0.1.1', adminToken)).statusCode).toBe(200);
    // Niepoprawny token liczy się po adresie.
    expect((await lookup('10.0.1.1', 'nie-token')).statusCode).toBe(429);
    for (let i = 0; i < 25; i++) {
      const method = i % 2 === 0 ? 'GET' : 'HEAD';
      const health = await app.inject({ method, url: '/health', remoteAddress: '10.0.1.1' });
      expect(health.statusCode).toBe(200);
      expect(health.headers['x-ratelimit-limit']).toBeUndefined();
    }
    const webhook = await app.inject({
      method: 'POST',
      url: '/payments/webhooks/stripe',
      remoteAddress: '10.0.1.1',
      payload: {},
    });
    expect(webhook.statusCode).not.toBe(429);
  });

  it('nagłówki bezpieczeństwa; pliki i media z sandbox, media dostępne dla innych pochodzeń', async () => {
    const health = await app.inject({ method: 'GET', url: '/health', remoteAddress: '10.0.2.1' });
    expect(health.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-frame-options': 'DENY',
      'cross-origin-resource-policy': 'same-site',
    });
    expect(health.headers['content-security-policy']).toBeUndefined();
    expect(health.headers['strict-transport-security']).toBeUndefined();
    const media = await app.inject({
      method: 'GET',
      url: `/media/${randomUUID()}/${'a'.repeat(64)}.png`,
      remoteAddress: '10.0.2.1',
    });
    expect(media.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(media.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    const file = await app.inject({
      method: 'GET',
      url: `/files/${randomUUID()}?exp=1&sig=x`,
      remoteAddress: '10.0.2.1',
    });
    expect(file.headers['cross-origin-resource-policy']).toBe('same-site');
    expect(file.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
  });

  it('/health podaje tylko stan; szczegóły z wersją PostGIS tylko dla operatora', async () => {
    const health = await app.inject({ method: 'GET', url: '/health', remoteAddress: '10.0.3.1' });
    expect(health.json()).toEqual({ status: 'ok' });
    expect((await app.inject({ method: 'GET', url: '/admin/health', remoteAddress: '10.0.3.1' })).statusCode).toBe(401);
    const details = await app.inject({
      method: 'GET',
      url: '/admin/health',
      remoteAddress: '10.0.3.1',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(details.statusCode).toBe(200);
    expect(details.json()).toMatchObject({ status: 'ok', database: 'ok', documents: 'up', broker: 'disabled' });
    expect(details.json().postgis).toMatch(/^3\./);
  });

  it('CORS i Socket.IO tylko z listy pochodzeń; odświeżenie sesji panelu wymaga Origin z listy (S17)', async () => {
    const preflight = (origin: string) =>
      app.inject({
        method: 'OPTIONS',
        url: '/admin/auth/refresh',
        remoteAddress: '10.0.4.1',
        headers: { origin, 'access-control-request-method': 'POST' },
      });
    expect((await preflight(PANEL)).headers['access-control-allow-origin']).toBe(PANEL);
    expect((await preflight('http://localhost:4444')).headers['access-control-allow-origin']).toBeUndefined();

    const refresh = (headers: Record<string, string>, remoteAddress: string) =>
      app.inject({ method: 'POST', url: '/admin/auth/refresh', remoteAddress, headers });
    expect((await refresh({}, '10.0.4.2')).json()).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });
    expect((await refresh({ origin: 'http://localhost:4444' }, '10.0.4.3')).statusCode).toBe(403);
    // Z dopuszczonego pochodzenia sprawdzane jest ciasteczko (tu go brak).
    expect((await refresh({ origin: PANEL }, '10.0.4.4')).statusCode).toBe(401);
    const logout = await app.inject({ method: 'POST', url: '/admin/auth/logout', remoteAddress: '10.0.4.5' });
    expect(logout.json()).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });

    const address = app.getHttpServer().address() as { port: number };
    const url = `http://127.0.0.1:${address.port}`;
    const connect = (origin?: string) =>
      new Promise<'connected' | 'refused'>((resolve) => {
        const socket = io(url, {
          transports: ['websocket'],
          auth: { token: adminToken },
          extraHeaders: origin ? { origin } : {},
          reconnection: false,
          timeout: 3000,
        });
        socket.on('connect', () => {
          socket.close();
          resolve('connected');
        });
        socket.on('connect_error', () => {
          socket.close();
          resolve('refused');
        });
      });
    expect(await connect(PANEL)).toBe('connected');
    expect(await connect()).toBe('connected');
    expect(await connect('http://obca-strona.test')).toBe('refused');
  });

  it('kody SMS tylko na numery z SMS_ALLOWED_PREFIXES; równoległe żądania na ten sam numer dają jeden kod (S6)', async () => {
    const foreign = await app.inject({
      method: 'POST',
      url: '/auth/otp',
      remoteAddress: '10.0.5.1',
      payload: { phone: '+420601234567' },
    });
    expect(foreign.statusCode).toBe(400);
    expect(foreign.json()).toMatchObject({ code: 'PHONE_NOT_SUPPORTED', details: { allowedPrefixes: '+48' } });

    const phone = '+48500900950';
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        app.inject({ method: 'POST', url: '/auth/otp', remoteAddress: `10.0.6.${i + 1}`, payload: { phone } }),
      ),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([202, 429, 429, 429, 429, 429]);
    expect(results.find((r) => r.statusCode === 429)!.json()).toMatchObject({
      code: 'RATE_LIMITED',
      details: { reason: 'OTP_COOLDOWN' },
    });
    expect(app.get(LoggingSmsGateway).sent.filter((m) => m.phone === phone)).toHaveLength(1);
    const rows = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM otp_codes WHERE phone = $1`, [phone]);
    expect(rows.rows[0]!.n).toBe(1);
  });
});
