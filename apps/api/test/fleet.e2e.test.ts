import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import * as core from '@hulajnogi/core';
import { runMigrations, seedDatabase, type PlacesFile } from '@hulajnogi/db';
import * as shared from '@hulajnogi/shared';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Pool } from 'pg';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/bootstrap.js';
import { loadConfig } from '../src/config.js';
import { CommandsService } from '../src/fleet/commands.service.js';
import { JOBS, JobsService } from '../src/jobs/jobs.service.js';
import { MqttService } from '../src/mqtt/mqtt.service.js';
import { TelemetryService } from '../src/telemetry/telemetry.service.js';
import { ackCommand, appDatabaseUrl, asStaff, staffToken } from './helpers.js';

const adminUrl = process.env.DATABASE_URL;
const dbName = `hulajnogi_fleet_api_${randomUUID().slice(0, 8)}`;

// Syntetyczne współrzędne testowe.
const places: PlacesFile = {
  city: 'Test',
  note: '',
  serviceArea: { code: 'AREA-TEST', name: 'Obszar testowy', centerPlace: 'P-01', radiusM: 3000 },
  places: [
    { code: 'P-01', name: 'Centrum', query: '', type: 'PARKING', radiusM: 400, capacity: 20, lat: 50.0, lon: 18.5 },
  ],
};

describe('wyliczenia w kontrakcie API są zgodne z packages/core', () => {
  it.each([
    ['FLEET_STATUSES', shared.FLEET_STATUSES, core.FLEET_STATUSES],
    ['SCOOTER_STATUSES', shared.SCOOTER_STATUSES, core.SCOOTER_STATUSES],
    ['OPERATOR_STATUSES', shared.OPERATOR_STATUSES, core.OPERATOR_STATUSES],
    ['SCOOTER_VARIANTS', shared.SCOOTER_VARIANTS, core.SCOOTER_VARIANTS],
    ['PANEL_COMMANDS', shared.PANEL_COMMANDS, core.PANEL_COMMANDS],
    ['COMMAND_STATUSES', shared.COMMAND_STATUSES, core.COMMAND_STATUSES],
  ])('%s', (_name, fromShared, fromCore) => {
    expect([...fromShared]).toEqual([...fromCore]);
  });

  it('limit potwierdzenia komendy w panelu jest ten sam co w core', () => {
    expect(shared.COMMAND_ACK_TIMEOUT_MS).toBe(core.COMMAND_ACK_TIMEOUT_MS);
  });

  it('komendy panelu mają nazwy z kontraktu MQTT', () => {
    for (const cmd of shared.PANEL_COMMANDS) expect(shared.commandNames).toContain(cmd.toLowerCase());
  });
});

describe.skipIf(!adminUrl)('API: flota, telemetria, komendy', () => {
  let admin: Pool;
  let pool: Pool;
  let app: NestFastifyApplication;
  let socket: Socket;
  let api: ReturnType<typeof asStaff>;
  let token: string;
  const received: shared.FleetMapScooter[][] = [];
  const commandEvents: shared.CommandView[] = [];
  const idOf = async (number: number) =>
    (await pool.query<{ id: string }>('SELECT id FROM scooters WHERE number = $1', [number])).rows[0]!.id;
  const mqtt = () => app.get(MqttService);
  const send = (topic: string, payload: unknown) => mqtt().dispatch(topic, Buffer.from(JSON.stringify(payload)));

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${dbName}`;
    pool = new Pool({ connectionString: url.toString() });
    pool.on('error', () => undefined);
    await runMigrations(pool);
    await seedDatabase(pool, { places, fleetSize: 4, admin: { email: 'a@test.local', name: 'A', passwordHash: 'x' } });

    app = await createApp(
      loadConfig({
        NODE_ENV: 'test',
        DATABASE_URL: url.toString(),
        API_DATABASE_URL: appDatabaseUrl(url.toString()),
        MQTT_ENABLED: 'false',
        JOBS_ENABLED: 'false',
        TELEMETRY_FLUSH_MS: '10000',
      }),
      { logger: false },
    );
    await app.listen({ port: 0, host: '127.0.0.1' });
    const adminId = (await pool.query<{ id: string }>(`SELECT id FROM staff WHERE email = 'a@test.local'`)).rows[0]!.id;
    token = await staffToken(app, adminId);
    api = asStaff(app, token);
    socket = io(await app.getUrl(), { transports: ['websocket'], auth: { token } });
    socket.on('fleet.updates', (u: shared.FleetMapScooter[]) => received.push(u));
    socket.on('fleet.command', (c: shared.CommandView) => commandEvents.push(c));
    expect(await socket.emitWithAck('fleet.subscribe')).toEqual({ ok: true });
  });

  afterAll(async () => {
    socket?.disconnect();
    await app?.close();
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });

  it('GET /admin/scooters zwraca stronę listy z licznikami statusu floty', async () => {
    const res = await api({ method: 'GET', url: '/admin/scooters?facets=fleetStatus&sort=-number&pageSize=2' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ page: 1, pageSize: 2, total: 4, facets: { fleetStatus: { OFFLINE: 4 } } });
    expect(body.items.map((s: shared.ScooterListItem) => s.number)).toEqual([4, 3]);
    expect(Object.keys(body.items[0]).sort()).toEqual(Object.keys(shared.scootersResource.fields).sort());
  });

  it('nieznany filtr i pole spoza białej listy kończą się VALIDATION_ERROR', async () => {
    const res = await api({ method: 'GET', url: '/admin/scooters?position=1&sort=passwordHash' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(res.json().details.map((i: shared.ListIssue) => i.code)).toEqual(['UNKNOWN_PARAM', 'UNKNOWN_SORT']);
  });

  it('model i hulajnoga: tworzenie, unikalność, konflikt wersji, wycofanie i archiwizacja', async () => {
    const model = await api({
      method: 'POST',
      url: '/admin/scooter-models',
      payload: { code: 'T-1', name: 'Testowy', rangeKm: 40 },
    });
    expect(model.statusCode).toBe(201);
    expect(model.json()).toMatchObject({ code: 'T-1', active: true, version: 1, scootersTotal: 0 });
    const modelId = model.json().id;

    const scooter = await api({
      method: 'POST',
      url: '/admin/scooters',
      payload: { number: 77, serialNumber: 'SC-TEST-77', variant: 'KOBALT', modelId },
    });
    expect(scooter.statusCode).toBe(201);
    expect(scooter.json()).toMatchObject({ number: 77, status: 'MAINTENANCE', fleetStatus: 'MAINTENANCE', version: 1 });
    const id = scooter.json().id;

    const duplicate = await api({
      method: 'POST',
      url: '/admin/scooters',
      payload: { number: 77, serialNumber: 'SC-OTHER', variant: 'KOBALT', modelId },
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toMatchObject({ code: 'ALREADY_EXISTS', details: { field: 'number' } });

    // Formularz floty nie omija reguły powrotu do floty (ADR 0055): nowa hulajnoga bez łączności i baterii zostaje
    // w serwisie, a po pierwszym sygnale z baterią ponad progiem wraca.
    const blocked = await api({
      method: 'PATCH',
      url: `/admin/scooters/${id}`,
      payload: { version: 1, status: 'AVAILABLE' },
    });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json()).toMatchObject({
      code: 'RETURN_TO_FLEET_BLOCKED',
      details: { blockers: ['OFFLINE', 'BATTERY_BELOW_THRESHOLD'] },
    });
    await pool.query(`UPDATE scooters SET online = true, battery_pct = 90, last_seen_at = now() WHERE id = $1`, [id]);
    const edited = await api({
      method: 'PATCH',
      url: `/admin/scooters/${id}`,
      payload: { version: 1, status: 'AVAILABLE' },
    });
    expect(edited.json()).toMatchObject({ status: 'AVAILABLE', statusReason: null, version: 2 });
    const stale = await api({
      method: 'PATCH',
      url: `/admin/scooters/${id}`,
      payload: { version: 1, variant: 'BETON' },
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: 'CONFLICT', details: { currentVersion: 2 } });
    const rental = await api({
      method: 'PATCH',
      url: `/admin/scooters/${id}`,
      payload: { version: 2, status: 'IN_USE' },
    });
    expect(rental.statusCode).toBe(400);

    const modelRemoval = await api({ method: 'DELETE', url: `/admin/scooter-models/${modelId}?version=1` });
    expect(modelRemoval.json()).toEqual({ outcome: 'ARCHIVED' });
    const inactive = await api({
      method: 'POST',
      url: '/admin/scooters',
      payload: { number: 78, serialNumber: 'SC-TEST-78', variant: 'KOBALT', modelId },
    });
    expect(inactive.json()).toMatchObject({ code: 'MODEL_INACTIVE' });

    const retired = await api({ method: 'DELETE', url: `/admin/scooters/${id}?version=2` });
    expect(retired.json()).toEqual({ outcome: 'RETIRED' });
    expect((await api({ method: 'GET', url: `/admin/scooters/${id}` })).json()).toMatchObject({
      status: 'RETIRED',
      statusReason: 'OTHER',
      version: 3,
    });
    // Wycofana wraca tylko do serwisu, z przyczyną pasującą do MAINTENANCE (wcześniej błąd 500 z CHECK).
    const restored = await api({
      method: 'PATCH',
      url: `/admin/scooters/${id}`,
      payload: { version: 3, status: 'MAINTENANCE' },
    });
    expect(restored.statusCode).toBe(200);
    expect(restored.json()).toMatchObject({ status: 'MAINTENANCE', statusReason: 'OTHER', version: 4 });
    // Otwarte zadanie: formularz nie przywróci do floty ani nie wycofa (jak „Wyłącz z ruchu”).
    await pool.query(`INSERT INTO service_tasks (scooter_id, type) VALUES ($1, 'INSPECTION')`, [id]);
    const withTask = await api({
      method: 'PATCH',
      url: `/admin/scooters/${id}`,
      payload: { version: 4, status: 'AVAILABLE' },
    });
    expect(withTask.json()).toMatchObject({ code: 'RETURN_TO_FLEET_BLOCKED', details: { blockers: ['OPEN_TASKS'] } });
    const retireWithTask = await api({ method: 'DELETE', url: `/admin/scooters/${id}?version=4` });
    expect(retireWithTask.json()).toMatchObject({ code: 'SCOOTER_HAS_OPEN_TASKS' });
    await pool.query(`UPDATE service_tasks SET status = 'CANCELLED', cancel_reason = 'test' WHERE scooter_id = $1`, [
      id,
    ]);
    expect((await api({ method: 'DELETE', url: `/admin/scooters/${id}?version=4` })).json()).toEqual({
      outcome: 'RETIRED',
    });

    const missing = await api({ method: 'GET', url: `/admin/scooters/${randomUUID()}` });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().code).toBe('NOT_FOUND');
  });

  it('status i telemetria z MQTT zmieniają stan hulajnogi i trafiają do panelu przez Socket.IO', async () => {
    send('scooters/0001/status', { online: true, firmware: 'v2.5.0' });
    const ts = new Date().toISOString();
    send('scooters/0001/telemetry', { ts, lat: 50.0005, lon: 18.5005, bat: 64, v: 0, locked: true });
    send('scooters/0001/telemetry', { ts, lat: 'zła', lon: 18.5, bat: 64, v: 0, locked: true });
    send('scooters/9998/telemetry', { ts, lat: 50, lon: 18.5, bat: 64, v: 0, locked: true });
    await app.get(TelemetryService).flush();

    // Zdarzenie statusu może przyjść po telemetrii (osobne zapytania); panel scala zmiany po lastSeenAt.
    const fromTelemetry = () => received.flat().find((u) => u.number === 1 && u.batteryPct === 64);
    await expect.poll(fromTelemetry).toBeDefined();
    expect(fromTelemetry()).toMatchObject({
      lat: 50.0005,
      lon: 18.5005,
      fleetStatus: 'AVAILABLE',
      online: true,
      locked: true,
    });

    const details = (await api({ method: 'GET', url: `/admin/scooters/${await idOf(1)}` })).json();
    expect(details).toMatchObject({
      batteryPct: 64,
      firmware: 'v2.5.0',
      online: true,
      parkingZoneCode: 'P-01',
      fleetStatus: 'AVAILABLE',
    });
    const map = (await api({ method: 'GET', url: '/admin/fleet/map' })).json() as shared.FleetMapScooter[];
    expect(map.find((s) => s.number === 1)).toMatchObject({ lat: 50.0005, fleetStatus: 'AVAILABLE' });
    expect(map.find((s) => s.number === 77)).toBeUndefined();
  });

  it('komenda z panelu: publikacja w MQTT, potwierdzenie, odrzucenie reguł i przekroczenie czasu', async () => {
    const id = await idOf(1);
    const ring = await api({ method: 'POST', url: `/admin/scooters/${id}/commands`, payload: { type: 'RING' } });
    expect(ring.statusCode).toBe(202);
    expect(ring.json()).toMatchObject({ type: 'RING', status: 'SENT', scooterNumber: 1 });
    const published = mqtt().published.at(-1)!;
    expect(published.topic).toBe('scooters/0001/cmd');
    expect(shared.commandSchema.parse(published.payload)).toMatchObject({ commandId: ring.json().id, cmd: 'ring' });

    await ackCommand(app, ring.json().id);
    await expect.poll(() => commandEvents.some((c) => c.id === ring.json().id && c.status === 'ACKED')).toBe(true);

    const unlock = await api({
      method: 'POST',
      url: `/admin/scooters/${id}/commands`,
      payload: { type: 'UNLOCK' },
    });
    expect(unlock.json()).toMatchObject({ code: 'UNLOCK_REQUIRES_MAINTENANCE' });
    const offline = await api({
      method: 'POST',
      url: `/admin/scooters/${await idOf(2)}/commands`,
      payload: { type: 'RING' },
    });
    expect(offline.json()).toMatchObject({ code: 'SCOOTER_OFFLINE' });

    const lock = await api({ method: 'POST', url: `/admin/scooters/${id}/commands`, payload: { type: 'LOCK' } });
    // Limit potwierdzenia planuje pg-boss w transakcji komendy (ADR 0037); w teście wywołujemy obsługę zadania.
    const jobs = app.get(JobsService);
    expect(jobs.sent.filter((j) => j.name === JOBS.commandAckTimeout).map((j) => j.data.commandId)).toContain(
      lock.json().id,
    );
    const lockMessage = mqtt().published.find((p) => (p.payload as shared.Command).commandId === lock.json().id);
    expect(lockMessage?.payload).toMatchObject({ cmd: 'lock', expiresAt: expect.any(String) });
    await jobs.run(JOBS.commandAckTimeout, { commandId: lock.json().id });
    const recent = (await api({ method: 'GET', url: `/admin/scooters/${id}/commands` })).json() as shared.CommandView[];
    expect(recent.map((c) => [c.id, c.status])).toEqual([
      [lock.json().id, 'TIMEOUT'],
      [ring.json().id, 'ACKED'],
    ]);
  });

  it('potwierdzenie z cudzego tematu albo z czasem urządzenia spoza okna nie zmienia komendy (ADR 0078)', async () => {
    const id = await idOf(1);
    const ring = await api({ method: 'POST', url: `/admin/scooters/${id}/commands`, payload: { type: 'RING' } });
    const commandId = ring.json().id as string;
    const handle = (number: number, offsetMs: number) =>
      app
        .get(CommandsService)
        .handleAck(
          number,
          Buffer.from(JSON.stringify({ commandId, ok: true, ts: new Date(Date.now() + offsetMs).toISOString() })),
        );
    const status = async () =>
      ((await api({ method: 'GET', url: `/admin/scooters/${id}/commands` })).json() as shared.CommandView[]).find(
        (c) => c.id === commandId,
      )?.status;

    await handle(2, 0);
    await handle(1, 120_000);
    await handle(1, -25 * 60 * 60_000);
    expect(await status()).toBe('SENT');
    await ackCommand(app, commandId);
    expect(await status()).toBe('ACKED');
  });

  it('telemetria z czasem urządzenia spoza okna jest odrzucana i liczona (ADR 0078)', async () => {
    const telemetry = app.get(TelemetryService);
    const before = telemetry.rejectionStats();
    const reading = (offsetMs: number) => ({
      ts: new Date(Date.now() + offsetMs).toISOString(),
      lat: 50.02,
      lon: 18.52,
      bat: 11,
      v: 0,
      locked: true,
    });
    send('scooters/0001/telemetry', reading(120_000));
    send('scooters/0001/telemetry', reading(-25 * 60 * 60_000));
    await telemetry.flush();
    expect(telemetry.rejectionStats()).toEqual({ FROM_FUTURE: before.FROM_FUTURE + 1, TOO_OLD: before.TOO_OLD + 1 });
    const details = (await api({ method: 'GET', url: `/admin/scooters/${await idOf(1)}` })).json();
    expect(details.batteryPct).not.toBe(11);
  });

  it('GET /zones zwraca aktywne strefy jako GeoJSON', async () => {
    const res = await api({ method: 'GET', url: '/zones' });
    expect(res.json()).toMatchObject({ type: 'FeatureCollection' });
    expect(res.json().features.map((f: { properties: { code: string } }) => f.properties.code)).toEqual([
      'AREA-TEST',
      'P-01',
    ]);
  });

  it('CORS dopuszcza panel z localhost', async () => {
    const res = await api({
      method: 'OPTIONS',
      url: '/admin/scooters',
      headers: { origin: 'http://localhost:3002', 'access-control-request-method': 'PATCH' },
    });
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3002');
  });
});
