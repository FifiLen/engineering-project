import 'reflect-metadata';
import type { RentalListItem, ZoneImpactRental } from '@hulajnogi/shared';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RentalsService } from '../src/rentals/rentals.service.js';
import { asStaff, staffToken } from './helpers.js';
import { operationsContext } from './operations-helpers.js';

/**
 * Dane klienta i położenie (grupa 7 poprawek iteracji 9): S9 położenie zajętej hulajnogi, S10 analiza wpływu strefy,
 * S11 `rentals.changed` w Socket.IO i S24 portfel klienta w panelu. Operator „bez danych klienta” ma rolę
 * z `zones.read`, `rentals.read` i `payments.read`, ale bez `users.read`.
 */
const adminUrl = process.env.DATABASE_URL;

const CITY = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [18.4, 49.9],
      [18.6, 49.9],
      [18.6, 50.1],
      [18.4, 50.1],
      [18.4, 49.9],
    ],
  ],
};

describe.skipIf(!adminUrl)('API: dane klienta i położenie bez users.read (S9, S10, S11, S24)', () => {
  let ctx: Awaited<ReturnType<typeof operationsContext>>;
  let alice: { id: string; token: string };
  let bob: { id: string; token: string };
  let rentalId: string;
  let limited: ReturnType<typeof asStaff>;
  let limitedToken: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    ctx = await operationsContext('customer_data', 3);
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    alice = await ctx.register('+48501000001', 'Alicja Testowa');
    bob = await ctx.register('+48501000002', 'Bogdan Testowy');
    rentalId = await ctx.ride(alice.token, 1);

    const role = await ctx.pool.query<{ id: string }>(
      `INSERT INTO roles (name, description) VALUES ('Bez danych klienta', NULL) RETURNING id`,
    );
    await ctx.pool.query(
      `INSERT INTO role_permissions (role_id, permission_code)
       SELECT $1, code FROM permissions WHERE code IN ('zones.read', 'rentals.read', 'payments.read')`,
      [role.rows[0]!.id],
    );
    const staff = await ctx.pool.query<{ id: string }>(
      `INSERT INTO staff (email, name, password_hash) VALUES ('bez-danych@test.local', 'Bez danych', 'x') RETURNING id`,
    );
    await ctx.pool.query(`INSERT INTO staff_roles (staff_id, role_id) VALUES ($1, $2)`, [
      staff.rows[0]!.id,
      role.rows[0]!.id,
    ]);
    limitedToken = await staffToken(ctx.app, staff.rows[0]!.id);
    limited = asStaff(ctx.app, limitedToken);
  });

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    await ctx?.close();
  });

  it('S9: położenie zajętej hulajnogi widzi tylko jej klient; wolna hulajnoga ma położenie dla każdego', async () => {
    const busy = await ctx.customer(bob.token)({ method: 'GET', url: '/scooters/by-number/1' });
    expect(busy.json()).toMatchObject({
      number: 1,
      lat: null,
      lon: null,
      available: false,
      unavailableReason: 'IN_USE',
    });
    const own = await ctx.customer(alice.token)({ method: 'GET', url: '/scooters/by-number/1' });
    expect(own.json()).toMatchObject({ number: 1, lat: 50.0, lon: 18.5 });
    const free = await ctx.customer(bob.token)({ method: 'GET', url: '/scooters/by-number/3' });
    expect(free.json()).toMatchObject({ number: 3, lat: 50.0, lon: 18.5, available: true });

    // Rezerwacja to też cudzy przejazd: widzi ją tylko rezerwujący.
    const reserve = await ctx.customer(bob.token)({
      method: 'POST',
      url: '/reservations',
      payload: { scooterId: await ctx.idOf(3) },
    });
    expect(reserve.statusCode).toBeLessThan(300);
    expect((await ctx.customer(alice.token)({ method: 'GET', url: '/scooters/by-number/3' })).json()).toMatchObject({
      lat: null,
      lon: null,
    });
    expect((await ctx.customer(bob.token)({ method: 'GET', url: '/scooters/by-number/3' })).json()).toMatchObject({
      lat: 50.0,
      reservedByMe: true,
    });
  });

  it('S10: analiza wpływu strefy bez users.read nie podaje imienia i nazwiska klienta', async () => {
    const hidden = await limited({ method: 'POST', url: '/admin/zones/impact', payload: { polygon: CITY } });
    expect(hidden.statusCode).toBe(200);
    expect(hidden.json<ZoneImpactRental[]>()).toEqual([
      expect.objectContaining({ rentalId, scooterNumber: 1, userName: null }),
    ]);
    const shown = await ctx.staff.admin({ method: 'POST', url: '/admin/zones/impact', payload: { polygon: CITY } });
    expect(shown.json<ZoneImpactRental[]>()).toEqual([
      expect.objectContaining({ rentalId, userName: 'Alicja Testowa' }),
    ]);

    const zone = await ctx.pool.query<{ id: string }>(`SELECT id FROM zones WHERE code = 'P-01'`);
    const details = await limited({ method: 'GET', url: `/admin/zones/${zone.rows[0]!.id}` });
    expect(details.statusCode).toBe(200);
    for (const r of details.json<{ rentals: ZoneImpactRental[] }>().rentals) expect(r.userName).toBeNull();
  });

  it('S11: rentals.changed bez users.read przychodzi bez danych klienta, z users.read pełny i jeden raz', async () => {
    const url = await ctx.app.getUrl();
    const subscribe = async (token: string) => {
      const socket = io(url, { transports: ['websocket'], auth: { token }, reconnection: false });
      sockets.push(socket);
      const events: RentalListItem[] = [];
      socket.on('rentals.changed', (rental: RentalListItem) => events.push(rental));
      await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
      expect(await socket.emitWithAck('rentals.subscribe')).toEqual({ ok: true });
      return events;
    };
    const masked = await subscribe(limitedToken);
    // Pokój `payments` (grupa 16 iteracji 9): `payment.updated` bez danych klienta, więc wystarczy `payments.read`.
    expect(await sockets.at(-1)!.emitWithAck('payments.subscribe')).toEqual({ ok: true });
    const full = await subscribe(await staffToken(ctx.app, ctx.staffIds.admin));

    await ctx.app.get(RentalsService).notify(rentalId);
    await expect.poll(() => masked.length + full.length).toBe(2);
    expect(masked[0]).toMatchObject({ id: rentalId, userId: alice.id, userName: null, userPhone: null });
    expect(full[0]).toMatchObject({ id: rentalId, userName: 'Alicja Testowa', userPhone: '+48501000001' });
  });

  it('S24: portfel klienta i zwrot salda bez users.read nie podają imienia ani telefonu przy kartach', async () => {
    await ctx.pool.query(
      `INSERT INTO payment_methods (user_id, provider_ref, brand, last4, exp_month, exp_year, is_default)
       VALUES ($1, 'pm_test_mask', 'visa', '4242', 12, 2030, true)`,
      [alice.id],
    );
    const hidden = await limited({ method: 'GET', url: `/admin/users/${alice.id}/wallet` });
    expect(hidden.statusCode).toBe(200);
    const methods = hidden.json<{
      paymentMethods: Array<{ userName: string | null; userPhone: string | null; last4: string }>;
    }>().paymentMethods;
    expect(methods).toEqual([expect.objectContaining({ last4: '4242', userName: null, userPhone: null })]);
    const shown = await ctx.staff.admin({ method: 'GET', url: `/admin/users/${alice.id}/wallet` });
    expect(shown.json<{ paymentMethods: unknown[] }>().paymentMethods).toEqual([
      expect.objectContaining({ userName: 'Alicja Testowa', userPhone: '+48501000001' }),
    ]);
  });
});
