import 'reflect-metadata';
import type { RoleListItem, StaffDetails } from '@hulajnogi/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asStaff, staffToken } from './helpers.js';
import { operationsContext } from './operations-helpers.js';

/**
 * Przydział ról w granicach uprawnień zlecającego (ADR 0085, S12). „Kierownik” ma uprawnienia Dyspozytora oraz
 * `staff.read` i `staff.manage`, ale nie `roles.manage`; „Opiekun ról” ma `roles.manage` i część katalogu.
 */
const adminUrl = process.env.DATABASE_URL;

describe.skipIf(!adminUrl)('API: przydział ról w granicach uprawnień zlecającego (ADR 0085)', () => {
  let ctx: Awaited<ReturnType<typeof operationsContext>>;
  let manager: ReturnType<typeof asStaff>;
  let keeper: ReturnType<typeof asStaff>;
  const roleIds: Record<string, string> = {};

  async function operatorWithRole(
    email: string,
    role: string,
    permissions: string[],
  ): Promise<ReturnType<typeof asStaff>> {
    const created = await ctx.pool.query<{ id: string }>(`INSERT INTO roles (name) VALUES ($1) RETURNING id`, [role]);
    roleIds[role] = created.rows[0]!.id;
    await ctx.pool.query(`INSERT INTO role_permissions (role_id, permission_code) SELECT $1, unnest($2::text[])`, [
      roleIds[role],
      permissions,
    ]);
    const staff = await ctx.pool.query<{ id: string }>(
      `INSERT INTO staff (email, name, password_hash) VALUES ($1, $2, 'x') RETURNING id`,
      [email, role],
    );
    await ctx.pool.query(`INSERT INTO staff_roles (staff_id, role_id) VALUES ($1, $2)`, [
      staff.rows[0]!.id,
      roleIds[role],
    ]);
    return asStaff(ctx.app, await staffToken(ctx.app, staff.rows[0]!.id));
  }

  const version = async (id: string) =>
    (await ctx.pool.query<{ version: number }>(`SELECT version FROM staff WHERE id = $1`, [id])).rows[0]!.version;

  beforeAll(async () => {
    ctx = await operationsContext('role_scope', 1);
    for (const r of (await ctx.pool.query<{ id: string; name: string }>(`SELECT id, name FROM roles`)).rows)
      roleIds[r.name] = r.id;
    const dispatcher = await ctx.pool.query<{ code: string }>(
      `SELECT permission_code AS code FROM role_permissions WHERE role_id = $1`,
      [roleIds.Dyspozytor],
    );
    manager = await operatorWithRole('kierownik@test.local', 'Kierownik', [
      ...dispatcher.rows.map((r) => r.code),
      'staff.read',
      'staff.manage',
    ]);
    keeper = await operatorWithRole('opiekun@test.local', 'Opiekun ról', [
      'roles.manage',
      'staff.read',
      'rentals.read',
    ]);
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('zaproszenie z rolą Administrator: 403 PERMISSION_ESCALATION z brakującymi uprawnieniami; z rolą Dyspozytor przechodzi', async () => {
    const admin = await manager({
      method: 'POST',
      url: '/admin/staff',
      payload: { email: 'drugi@test.local', name: 'Drugi adres', roleIds: [roleIds.Administrator] },
    });
    expect(admin.statusCode).toBe(403);
    expect(admin.json()).toMatchObject({
      code: 'PERMISSION_ESCALATION',
      details: { missing: expect.arrayContaining(['roles.manage']) },
    });
    expect((await ctx.pool.query(`SELECT 1 FROM staff WHERE email = 'drugi@test.local'`)).rowCount).toBe(0);

    const dispatcher = await manager({
      method: 'POST',
      url: '/admin/staff',
      payload: { email: 'nowy@test.local', name: 'Nowy Dyspozytor', roleIds: [roleIds.Dyspozytor] },
    });
    expect(dispatcher.statusCode).toBe(201);
    const invited = dispatcher.json<{ staff: StaffDetails }>().staff;
    expect(invited.permissions).toContain('rentals.read');

    // Dodanie roli Administrator już istniejącemu operatorowi też jest eskalacją.
    const promote = await manager({
      method: 'PATCH',
      url: `/admin/staff/${invited.id}`,
      payload: { version: invited.version, roleIds: [roleIds.Dyspozytor, roleIds.Administrator] },
    });
    expect(promote.statusCode).toBe(403);
    expect(promote.json()).toMatchObject({ code: 'PERMISSION_ESCALATION' });
    const rename = await manager({
      method: 'PATCH',
      url: `/admin/staff/${invited.id}`,
      payload: { version: invited.version, name: 'Dyspozytor Nowy' },
    });
    expect(rename.statusCode).toBe(200);
  });

  it('konto Administratora: dezaktywacja, zmiana danych, reset TOTP i sesje dają 403, a stan się nie zmienia', async () => {
    const id = ctx.staffIds.admin;
    const v = await version(id);
    await staffToken(ctx.app, id);
    const family = (
      await ctx.pool.query<{ family_id: string }>(`SELECT family_id FROM staff_sessions WHERE staff_id = $1 LIMIT 1`, [
        id,
      ])
    ).rows[0]!.family_id;
    const attempts = [
      { method: 'DELETE' as const, url: `/admin/staff/${id}?version=${v}` },
      { method: 'PATCH' as const, url: `/admin/staff/${id}`, payload: { version: v, email: 'przejety@test.local' } },
      { method: 'POST' as const, url: `/admin/staff/${id}/totp-reset`, payload: { version: v } },
      { method: 'POST' as const, url: `/admin/staff/${id}/sessions/revoke` },
      { method: 'POST' as const, url: `/admin/staff-sessions/${family}/revoke`, payload: {} },
    ];
    for (const request of attempts) {
      const res = await manager(request);
      expect(res.statusCode, request.url).toBe(403);
      expect(res.json().code).toBe('PERMISSION_ESCALATION');
    }
    const state = await ctx.pool.query<{ active: boolean; email: string; revoked: number }>(
      `SELECT s.active, s.email, (SELECT count(*)::int FROM staff_sessions WHERE staff_id = s.id AND revoked_at IS NOT NULL) AS revoked
         FROM staff s WHERE s.id = $1`,
      [id],
    );
    expect(state.rows[0]).toEqual({ active: true, email: 'a@test.local', revoked: 0 });
  });

  it('konto Dyspozytora mieści się w zakresie Kierownika: dezaktywacja przechodzi', async () => {
    const id = ctx.staffIds.dispatcher;
    const res = await manager({ method: 'DELETE', url: `/admin/staff/${id}?version=${await version(id)}` });
    expect(res.statusCode).toBe(200);
  });

  it('zaproszenie Administratora z listy zaproszeń: ponowienie i unieważnienie dają 403', async () => {
    const invited = await ctx.staff.admin({
      method: 'POST',
      url: '/admin/staff',
      payload: { email: 'admin2@test.local', name: 'Drugi Administrator', roleIds: [roleIds.Administrator] },
    });
    expect(invited.statusCode).toBe(201);
    const invitation = (
      await ctx.pool.query<{ id: string }>(
        `SELECT i.id FROM staff_invitations i JOIN staff s ON s.id = i.staff_id WHERE s.email = 'admin2@test.local'`,
      )
    ).rows[0]!.id;
    for (const action of ['resend', 'revoke']) {
      const res = await manager({
        method: 'POST',
        url: `/admin/staff-invitations/${invitation}/${action}`,
        payload: {},
      });
      expect(res.statusCode, action).toBe(403);
      expect(res.json().code).toBe('PERMISSION_ESCALATION');
    }
  });

  it('edycja roli: dodać można tylko własne uprawnienie, odebrać każde; nowa rola tak samo', async () => {
    const role = async () =>
      (await keeper({ method: 'GET', url: `/admin/roles/${roleIds.Serwisant}` })).json<
        RoleListItem & { version: number }
      >();
    const current = await role();
    const add = await keeper({
      method: 'PATCH',
      url: `/admin/roles/${roleIds.Serwisant}`,
      payload: { version: current.version, permissions: [...current.permissions, 'audit.read'] },
    });
    expect(add.statusCode).toBe(403);
    expect(add.json()).toMatchObject({ code: 'PERMISSION_ESCALATION', details: { missing: ['audit.read'] } });

    const removed = current.permissions.filter((p) => p !== 'scooters.read');
    const remove = await keeper({
      method: 'PATCH',
      url: `/admin/roles/${roleIds.Serwisant}`,
      payload: { version: current.version, permissions: removed },
    });
    expect(remove.statusCode).toBe(200);
    expect((await role()).permissions).not.toContain('scooters.read');

    const create = await keeper({
      method: 'POST',
      url: '/admin/roles',
      payload: { name: 'Audytor', permissions: ['audit.read'] },
    });
    expect(create.statusCode).toBe(403);
    const own = await keeper({
      method: 'POST',
      url: '/admin/roles',
      payload: { name: 'Podgląd przejazdów', permissions: ['rentals.read'] },
    });
    expect(own.statusCode).toBe(201);
  });

  it('lista ról podaje kody uprawnień, a karta operatora uprawnienia z ról (panel wyłącza role i działania poza zakresem)', async () => {
    const roles = await ctx.staff.admin({ method: 'GET', url: '/admin/roles?pageSize=100' });
    const admin = roles.json<{ items: RoleListItem[] }>().items.find((r) => r.name === 'Administrator')!;
    expect(admin.permissions).toContain('roles.manage');
    expect(admin.permissions).toHaveLength(admin.permissionsCount);
    const card = await manager({ method: 'GET', url: `/admin/staff/${ctx.staffIds.admin}` });
    expect(card.json<StaffDetails>().permissions).toContain('roles.manage');
  });
});
