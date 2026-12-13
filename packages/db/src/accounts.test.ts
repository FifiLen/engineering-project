/**
 * Testy integracyjne modułów Konta i Dostęp (iteracja 2) na prawdziwym PostgreSQL: repozytoria,
 * listy panelu, zaproszenie administratora z terminala i strażnik ostatniego zarządzającego rolami.
 */
import { randomUUID } from 'node:crypto';
import { auditEntry, countRoleManagers, PERMISSIONS, type Permission } from '@hulajnogi/core';
import {
  auditLogResource,
  parseListQuery,
  staffResource,
  usersResource,
  type ListQuery,
  type ResourceDefinition,
} from '@hulajnogi/shared';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inviteAdministrator, inviteExistingStaff } from './bootstrap.js';
import { createDb, type Database } from './client.js';
import { runMigrations } from './migrator.js';
import { DrizzleAuditLogRepository } from './repositories/audit.repository.js';
import { DrizzleConsentRepository } from './repositories/consents.repository.js';
import { DrizzleCustomerRepository } from './repositories/customers.repository.js';
import { DrizzleLegalDocumentRepository } from './repositories/legal-documents.repository.js';
import { DrizzleOtpRepository } from './repositories/otp.repository.js';
import { DrizzleRoleRepository } from './repositories/roles.repository.js';
import { DrizzleCustomerSessionRepository, DrizzleStaffSessionRepository } from './repositories/sessions.repository.js';
import { DrizzleInvitationRepository, DrizzleStaffRepository } from './repositories/staff.repository.js';
import { seedDatabase } from './seed.js';
import { hashToken } from './tokens.js';

const adminUrl = process.env.DATABASE_URL;
const dbName = `hulajnogi_accounts_${randomUUID().slice(0, 8)}`;
const t0 = new Date('2026-11-16T12:00:00Z');
const after = (seconds: number) => new Date(t0.getTime() + seconds * 1000);

const parse = (def: ResourceDefinition, qs: string): ListQuery => {
  const result = parseListQuery(def, new URLSearchParams(qs));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.query;
};

describe.skipIf(!adminUrl)('konta i dostęp w bazie', () => {
  let admin: Pool;
  let pool: Pool;
  let db: Database;
  let adminId: string;
  let databaseUrl: string;

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${dbName}`;
    databaseUrl = url.toString();
    pool = new Pool({ connectionString: databaseUrl });
    pool.on('error', () => undefined);
    await runMigrations(pool);
    await seedDatabase(pool, {
      places: {
        city: 'Test',
        note: '',
        serviceArea: { code: 'AREA-TEST', name: 'Obszar', centerPlace: 'P-01', radiusM: 1000 },
        places: [{ code: 'P-01', name: 'Centrum', query: '', type: 'PARKING', radiusM: 100, lat: 50, lon: 18.5 }],
      },
      fleetSize: 1,
      admin: { email: 'a@test.local', name: 'Piotr Mazur', passwordHash: 'x' },
      staff: [{ email: 'd@test.local', name: 'Marta Wiśniewska', role: 'Dyspozytor', passwordHash: 'x' }],
      documents: [
        { slug: 'regulamin', name: 'Regulamin', consentType: 'TERMS', title: 'Regulamin', bodyMd: 'Wersja 1' },
        {
          slug: 'polityka-prywatnosci',
          name: 'Polityka',
          consentType: 'PRIVACY',
          title: 'Polityka',
          bodyMd: 'Wersja 1',
        },
        { slug: 'zasady-jazdy', name: 'Zasady jazdy', consentType: null, title: 'Zanim ruszysz', bodyMd: 'Kask' },
      ],
    });
    db = createDb(pool);
    adminId = (await pool.query<{ id: string }>(`SELECT id FROM staff WHERE email = 'a@test.local'`)).rows[0]!.id;
  });

  afterAll(async () => {
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });

  /** Bez przerwy i z dużym limitem: testy prób nie sprawdzają limitów wysyłki. */
  const noLimits = { cooldownSeconds: 0, maxPerHour: 100 };

  it('kody SMS: najnowszy kod, liczenie prób i jednokrotne zużycie', async () => {
    const otp = new DrizzleOtpRepository(db);
    await otp.issue('+48500100100', 'h1', after(300), 'LOGIN', t0, noLimits);
    await otp.issue('+48500100100', 'h2', after(360), 'LOGIN', after(1), noLimits);
    expect(await otp.issuedSince('+48500100100', after(-60))).toHaveLength(2);
    const latest = (await otp.findLatest('+48500100100'))!;
    expect(latest.codeHash).toBe('h2');
    expect(await otp.takeAttempt(latest.id, 5, t0)).toBe(1);
    expect((await otp.findLatest('+48500100100'))!.attempts).toBe(1);
    expect(await otp.takeAttempt(latest.id, 5, after(360))).toBeNull();
    expect(await otp.consume(latest.id, t0)).toBe(true);
    expect(await otp.consume(latest.id, t0)).toBe(false);
    expect(await otp.takeAttempt(latest.id, 5, t0)).toBeNull();
  });

  it('kody SMS: równoległe próby dostają kolejne numery, najwyżej pięć (S5)', async () => {
    const otp = new DrizzleOtpRepository(db);
    const id = (await otp.issue('+48500100101', 'h', after(300), 'LOGIN', t0, noLimits))!;
    const attempts = await Promise.all(Array.from({ length: 20 }, () => otp.takeAttempt(id, 5, t0)));
    expect(attempts.filter((a) => a !== null).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(attempts.filter((a) => a === null)).toHaveLength(15);
    expect((await otp.findLatest('+48500100101'))!.attempts).toBe(5);
  });

  it('kody SMS: przerwa i limit na godzinę w bazie, także przy równoległych żądaniach (S6)', async () => {
    const otp = new DrizzleOtpRepository(db);
    const limits = { cooldownSeconds: 60, maxPerHour: 3 };
    const phone = '+48500100102';
    const parallel = await Promise.all(
      Array.from({ length: 10 }, (_, i) => otp.issue(phone, `h${i}`, after(300), 'REGISTER', t0, limits)),
    );
    expect(parallel.filter((id) => id !== null)).toHaveLength(1);
    expect(await otp.issue(phone, 'x', after(359), 'LOGIN', after(59), limits)).toBeNull();
    expect(await otp.issue(phone, 'x', after(360), 'LOGIN', after(60), limits)).not.toBeNull();
    expect(await otp.issue(phone, 'x', after(420), 'LOGIN', after(120), limits)).not.toBeNull();
    // Trzy kody w ostatniej godzinie: czwarty dopiero, gdy pierwszy wypadnie z okna.
    expect(await otp.issue(phone, 'x', after(480), 'LOGIN', after(180), limits)).toBeNull();
    expect(await otp.issue(phone, 'x', after(3901), 'LOGIN', after(3601), limits)).not.toBeNull();
    expect(await otp.issuedSince(phone, after(-60))).toHaveLength(4);
  });

  it('klienci: jedno konto na numer, blokada z wersją rekordu, lista z filtrami', async () => {
    const customers = new DrizzleCustomerRepository(db);
    const first = await customers.createOrGet('+48500200200');
    const second = await customers.createOrGet('+48500200200');
    expect(first.created).toBe(true);
    expect(second).toEqual({ record: first.record, created: false });

    const { id, version } = first.record;
    expect(await customers.updateProfile(id, version, { name: 'Anna Kowalczyk', email: 'anna@przyklad.pl' })).toBe(
      true,
    );
    expect(await customers.block(id, version, 'UNPAID_BALANCE', t0)).toBe(false);
    expect(await customers.block(id, version + 1, 'UNPAID_BALANCE', t0)).toBe(true);

    const blocked = await customers.list(parse(usersResource, 'status=BLOCKED&facets=blockedReason'));
    expect(blocked.items.map((u) => u.name)).toEqual(['Anna Kowalczyk']);
    expect(blocked.facets.blockedReason).toEqual({ UNPAID_BALANCE: 1 });
    expect((await customers.list(parse(usersResource, 'q=500 200'))).total).toBe(0);
    expect((await customers.list(parse(usersResource, 'q=500200'))).total).toBe(1);

    expect(await customers.unblock(id, version + 2)).toBe(true);
    expect((await customers.findById(id))!.status).toBe('ACTIVE');
    const other = await customers.createOrGet('+48500200201');
    await expect(customers.updateProfile(other.record.id, 1, { email: 'anna@przyklad.pl' })).rejects.toThrow(
      expect.objectContaining({ code: 'ALREADY_EXISTS', details: { field: 'email' } }),
    );
  });

  it('sesje: rotacja w rodzinie, wyścig dwóch rotacji, unieważnienie rodziny i wszystkich sesji', async () => {
    const customers = new DrizzleCustomerRepository(db);
    const { record } = await customers.createOrGet('+48500300300');
    const sessions = new DrizzleCustomerSessionRepository(db);
    const first = await sessions.create({
      ownerId: record.id,
      tokenHash: 't1',
      expiresAt: after(86400),
      device: 'iPhone 15',
    });
    const next = await sessions.rotate(
      first.id,
      { ownerId: record.id, familyId: first.familyId, tokenHash: 't2', expiresAt: after(86400), device: 'iPhone 15' },
      t0,
    );
    expect(next!.familyId).toBe(first.familyId);
    expect(
      await sessions.rotate(
        first.id,
        { ownerId: record.id, familyId: first.familyId, tokenHash: 't3', expiresAt: after(86400), device: null },
        t0,
      ),
    ).toBeNull();
    expect(await sessions.findByTokenHash('t1')).toMatchObject({ replacedBy: next!.id, revokedAt: t0 });
    expect(await sessions.findByTokenHash('t3')).toBeNull();

    await sessions.create({ ownerId: record.id, tokenHash: 't4', expiresAt: after(86400), device: 'Pixel 8' });
    expect(await sessions.active(record.id, t0)).toHaveLength(2);
    expect(await sessions.revokeFamily(first.familyId, t0)).toBe(1);
    expect(await sessions.revokeAllForOwner(record.id)).toBe(1);
    expect(await sessions.active(record.id, t0)).toEqual([]);

    const staffSessions = new DrizzleStaffSessionRepository(db);
    await staffSessions.create({ ownerId: adminId, tokenHash: 's1', expiresAt: after(3600), device: 'Chrome, macOS' });
    expect((await staffSessions.active(adminId, t0))[0]).toMatchObject({ device: 'Chrome, macOS' });
    expect(await staffSessions.revokeAllForOwner(adminId)).toBe(1);
  });

  it('sesje: unieważnienie rodziny albo wszystkich sesji w trakcie rotacji obejmuje następcę (dwa połączenia)', async () => {
    const { record } = await new DrizzleCustomerRepository(db).createOrGet('+48500300301');
    const sessions = new DrizzleCustomerSessionRepository(db);

    /** Rotacja w otwartej transakcji, która czeka po wstawieniu następcy, aż test wywoła drugie połączenie. */
    async function raceRotation(tokenHash: string, revoke: () => Promise<number>) {
      const first = await sessions.create({ ownerId: record.id, tokenHash, expiresAt: after(86400), device: null });
      let inserted!: () => void;
      const ready = new Promise<void>((resolve) => (inserted = resolve));
      let finish!: () => void;
      const gate = new Promise<void>((resolve) => (finish = resolve));
      const rotation = db.transaction(async (tx) => {
        const next = await new DrizzleCustomerSessionRepository(tx).rotate(
          first.id,
          {
            ownerId: record.id,
            familyId: first.familyId,
            tokenHash: `${tokenHash}-next`,
            expiresAt: after(86400),
            device: null,
          },
          t0,
        );
        inserted();
        await gate;
        return next;
      });
      await ready;
      // Drugie połączenie: unieważnienie startuje, gdy rotacja jeszcze trwa (następca wstawiony, bez zatwierdzenia).
      const revoked = revoke();
      await new Promise((resolve) => setTimeout(resolve, 150));
      finish();
      const next = await rotation;
      return { next: next!, count: await revoked };
    }

    // Wcześniej unieważnienie czekało na wiersz poprzednika i nie widziało następcy, więc następca zostawał ważny.
    const family = await raceRotation('race-family', async () => {
      const found = await sessions.findByTokenHash('race-family');
      return sessions.revokeFamily(found!.familyId, after(1));
    });
    expect(family.count).toBe(1);
    expect((await sessions.findByTokenHash('race-family-next'))!.revokedAt).toEqual(after(1));

    const owner = await raceRotation('race-owner', () => sessions.revokeAllForOwner(record.id));
    expect(owner.count).toBe(1);
    expect((await sessions.findByTokenHash('race-owner-next'))!.revokedAt).not.toBeNull();
    expect(await sessions.active(record.id, t0)).toEqual([]);
  });

  it('listy w transakcji: zapytania po kolei na jednym połączeniu, kolejne partie bez count(*)', async () => {
    const spyPool = new Pool({ connectionString: databaseUrl });
    let inFlight = 0;
    let maxInFlight = 0;
    const counts: string[] = [];
    spyPool.on('connect', (client) => {
      const query = client.query.bind(client) as (...args: unknown[]) => unknown;
      (client as unknown as { query: (...args: unknown[]) => unknown }).query = (...args: unknown[]) => {
        const text = typeof args[0] === 'string' ? args[0] : ((args[0] as { text?: string })?.text ?? '');
        if (/count\(\*\)/.test(text)) counts.push(text);
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        const result = query(...args);
        if (result && typeof (result as Promise<unknown>).finally === 'function') {
          return (result as Promise<unknown>).finally(() => inFlight--);
        }
        inFlight--;
        return result;
      };
    });
    try {
      const spyDb = createDb(spyPool);
      const query = parse(staffResource, 'facets=status,totpEnabled');
      const inTx = await spyDb.transaction((tx) => new DrizzleStaffRepository(tx).list(query));
      // Na transakcji (jedno połączenie) wcześniej `Promise.all` wysyłał wiersze, liczbę i liczniki naraz.
      expect(maxInFlight).toBe(1);
      expect(inTx.total).toBeGreaterThan(0);
      expect(Object.keys(inTx.facets)).toEqual(['status', 'totpEnabled']);

      counts.length = 0;
      const page = await spyDb.transaction((tx) =>
        new DrizzleStaffRepository(tx).list({ ...query, facets: [], page: 1, pageSize: 1, withTotal: false }),
      );
      expect(counts).toEqual([]);
      expect(page.items).toHaveLength(1);
      expect(page.total).toBe(1);
    } finally {
      await spyPool.end();
    }
  });

  it('zgody: dokumenty do akceptacji, idempotentny zapis i nowa wersja dokumentu', async () => {
    const { record } = await new DrizzleCustomerRepository(db).createOrGet('+48500400400');
    const consentsRepo = new DrizzleConsentRepository(db);
    const legal = new DrizzleLegalDocumentRepository(db);
    expect((await consentsRepo.pendingDocuments(record.id)).map((d) => d.slug)).toEqual([
      'regulamin',
      'polityka-prywatnosci',
    ]);

    for (const type of ['TERMS', 'PRIVACY'] as const) {
      const doc = await consentsRepo.currentDocument(type);
      await consentsRepo.accept(record.id, type, doc);
      await consentsRepo.accept(record.id, type, doc);
    }
    await consentsRepo.accept(record.id, 'AGE', null);
    expect(await consentsRepo.pendingDocuments(record.id)).toEqual([]);
    expect(await consentsRepo.statuses(record.id)).toEqual(
      expect.arrayContaining([
        { type: 'TERMS', isCurrent: true },
        { type: 'AGE', isCurrent: true },
      ]),
    );

    const page = (await legal.list()).find((d) => d.slug === 'regulamin')!;
    const draft = await legal.createDraft(page.id, 2, { title: 'Regulamin', bodyMd: 'Wersja 2' }, adminId);
    expect(await legal.updateDraft(draft.id, 1, { changeSummary: 'Nowe zasady parkowania' })).toBe(true);
    // Blokada optymistyczna wersji roboczej (migracja 0011): stara wersja nie nadpisuje zmian.
    expect(await legal.updateDraft(draft.id, 1, { changeSummary: 'Nieaktualne' })).toBe(false);
    expect((await legal.findById(page.id))!.draft).toMatchObject({
      versionNo: 2,
      version: 2,
      changeSummary: 'Nowe zasady parkowania',
    });
    await legal.publish(draft.id, t0);

    expect(await consentsRepo.pendingDocuments(record.id)).toEqual([
      expect.objectContaining({ slug: 'regulamin', versionNo: 2, changeSummary: 'Nowe zasady parkowania' }),
    ]);
    const views = await consentsRepo.views(record.id);
    expect(views.find((v) => v.type === 'TERMS')).toMatchObject({
      versionNo: 1,
      currentVersionNo: 2,
      isCurrent: false,
    });
    const versions = await legal.versions(page.id);
    expect(versions.map((v) => [v.versionNo, v.status, v.acceptances])).toEqual([
      [2, 'PUBLISHED', 0],
      [1, 'ARCHIVED', 1],
    ]);
    expect(versions[1]!.supersededAt).toEqual(t0);
    expect((await legal.published('regulamin'))!.versionNo).toBe(2);
    expect((await legal.list()).find((d) => d.slug === 'regulamin')).toMatchObject({
      publishedVersionNo: 2,
      hasDraft: false,
    });
    expect(await consentsRepo.revoke(record.id, 'TERMS', t0)).toBe(1);
  });

  it('zaproszenie administratora z terminala: konto z rolą, link jednorazowy, ponowne zaproszenie', async () => {
    // Chwila zaproszenia względem bieżącego czasu: `CHECK (expires_at > created_at)` porównuje termin z `now()` bazy,
    // więc stała data testu (t0 + 72 h) przestaje przechodzić po trzech dniach.
    const base = new Date(Date.now() + 60_000);
    const at = (seconds: number) => new Date(base.getTime() + seconds * 1000);
    const first = await inviteAdministrator(pool, { email: ' Nowy.Admin@Operator.pl ', name: 'Nowy Admin' }, at(0));
    expect(first.created).toBe(true);
    const invitations = new DrizzleInvitationRepository(db);
    const found = (await invitations.findByTokenHash(hashToken(first.token)))!;
    expect(found).toMatchObject({
      staffEmail: 'nowy.admin@operator.pl',
      invitedByName: null,
      expiresAt: at(72 * 3600),
    });

    const again = await inviteAdministrator(pool, { email: 'nowy.admin@operator.pl', name: 'Nowy Admin' }, at(60));
    expect(again).toMatchObject({ staffId: first.staffId, created: false });
    expect((await invitations.findByTokenHash(hashToken(first.token)))!.revokedAt).toEqual(at(60));

    const staffRepo = new DrizzleStaffRepository(db);
    expect(await staffRepo.permissions(first.staffId)).toEqual([...PERMISSIONS].sort());
    const listed = await staffRepo.list(parse(staffResource, 'status=INVITED'));
    expect(listed.items).toEqual([
      expect.objectContaining({ email: 'nowy.admin@operator.pl', roles: ['Administrator'] }),
    ]);

    const invitation = (await invitations.findByTokenHash(hashToken(again.token)))!;
    expect(await invitations.accept(invitation.id, at(120))).toBe(true);
    expect(await invitations.accept(invitation.id, at(120))).toBe(false);
    await staffRepo.setPassword(first.staffId, 'argon2-hash');
    await expect(inviteAdministrator(pool, { email: 'nowy.admin@operator.pl', name: 'X' })).rejects.toThrow(
      expect.objectContaining({ code: 'STAFF_ALREADY_ACTIVATED' }),
    );
  });

  it('operatorzy: logowanie, TOTP, role, filtr ról na liście i reguła ostatniego zarządzającego', async () => {
    const staffRepo = new DrizzleStaffRepository(db);
    const roleRepo = new DrizzleRoleRepository(db);
    const dispatcherId = (await staffRepo.findAuthByEmail('d@test.local'))!.id;

    expect(await staffRepo.takeLoginAttempt(dispatcherId, 5, t0)).toBe(1);
    expect(await staffRepo.takeLoginAttempt(dispatcherId, 5, t0)).toBe(2);
    await staffRepo.setPendingTotp(dispatcherId, 'enc');
    expect(await staffRepo.findAuthById(dispatcherId)).toMatchObject({
      failedLogins: 2,
      totpConfirmed: false,
      passwordSet: true,
    });
    await staffRepo.confirmTotp(dispatcherId, t0, 100);
    expect(await staffRepo.recordLogin(dispatcherId, t0, 101)).toBe(true);
    expect(await staffRepo.findAuthById(dispatcherId)).toMatchObject({
      failedLogins: 0,
      totpConfirmed: true,
      totpLastStep: 101,
    });
    // Ten sam albo wcześniejszy krok TOTP nie otwiera drugiej sesji (S5).
    expect(await staffRepo.recordLogin(dispatcherId, t0, 101)).toBe(false);
    expect(await staffRepo.recordLogin(dispatcherId, t0, 100)).toBe(false);

    // Równoległe próby logowania: kolejne numery, najwyżej pięć; ostatnia nieudana blokuje konto (S5).
    const attempts = await Promise.all(
      Array.from({ length: 12 }, () => staffRepo.takeLoginAttempt(dispatcherId, 5, t0)),
    );
    expect(attempts.filter((a) => a !== null).sort()).toEqual([1, 2, 3, 4, 5]);
    await staffRepo.settleLoginAttempt(dispatcherId, true, null);
    expect((await staffRepo.findAuthById(dispatcherId))!.failedLogins).toBe(4);
    await staffRepo.settleLoginAttempt(dispatcherId, false, after(900));
    expect(await staffRepo.findAuthById(dispatcherId)).toMatchObject({ failedLogins: 0, lockedUntil: after(900) });
    expect(await staffRepo.takeLoginAttempt(dispatcherId, 5, after(600))).toBeNull();
    // Wygasła blokada: licznik od nowa, a dobre hasło oddaje próbę.
    expect(await staffRepo.takeLoginAttempt(dispatcherId, 5, after(900))).toBe(1);
    await staffRepo.settleLoginAttempt(dispatcherId, true, null);
    expect(await staffRepo.findAuthById(dispatcherId)).toMatchObject({ failedLogins: 0, lockedUntil: null });

    const roleIds = Object.fromEntries(
      (await pool.query<{ name: string; id: string }>('SELECT name, id FROM roles')).rows.map((r) => [r.name, r.id]),
    );
    const previous = await staffRepo.setRoles(dispatcherId, [roleIds.Dyspozytor!, roleIds.Serwisant!], adminId);
    expect(previous).toEqual([roleIds.Dyspozytor]);
    const byRole = await staffRepo.list(parse(staffResource, `roleIds=${roleIds.Serwisant}&facets=status,totpEnabled`));
    expect(byRole.items.map((s) => s.email)).toEqual(['d@test.local']);
    expect(byRole.items[0]!.roles).toEqual(['Dyspozytor', 'Serwisant']);
    expect(byRole.facets.totpEnabled).toEqual({ true: 1 });

    const snapshot = await staffRepo.accessSnapshot();
    const map = await roleRepo.permissionMap();
    expect(countRoleManagers(snapshot, map)).toBeGreaterThanOrEqual(1);
    const withoutManage = new Map(map);
    withoutManage.set(
      roleIds.Administrator!,
      map.get(roleIds.Administrator!)!.filter((p) => p !== 'roles.manage'),
    );
    expect(countRoleManagers(snapshot, withoutManage)).toBe(0);

    // Zapis macierzy Administratora bez roles.manage odrzuca baza (wyzwalacz z migracji 0004).
    const adminRole = (await roleRepo.findById(roleIds.Administrator!))!;
    await expect(
      roleRepo.setPermissions(
        adminRole.id,
        adminRole.version,
        adminRole.permissions.filter((p) => p !== 'roles.manage'),
      ),
    ).rejects.toThrow(expect.objectContaining({ code: 'LAST_ROLE_MANAGER' }));
  });

  it('role: tworzenie, macierz uprawnień z wersją, unikalna nazwa, usunięcie', async () => {
    const roleRepo = new DrizzleRoleRepository(db);
    const { id } = await roleRepo.create({ name: 'Koordynator serwisu', description: null });
    await expect(roleRepo.create({ name: 'Koordynator serwisu', description: null })).rejects.toThrow(
      expect.objectContaining({ code: 'ALREADY_EXISTS', details: { field: 'name' } }),
    );
    const perms: Permission[] = ['service.read', 'service.manage', 'reports.reliability'];
    expect(await roleRepo.setPermissions(id, 1, perms)).toBe(true);
    expect(await roleRepo.setPermissions(id, 1, ['service.read'])).toBe(false);
    expect(await roleRepo.setPermissions(id, 2, ['service.read', 'tickets.read'])).toBe(true);
    const role = (await roleRepo.findById(id))!;
    expect(role).toMatchObject({
      permissions: ['service.read', 'tickets.read'],
      staffCount: 0,
      isSystem: false,
      version: 3,
    });
    expect((await roleRepo.details(id))!.permissionsCount).toBe(2);
    expect((await roleRepo.catalog()).length).toBe(PERMISSIONS.length);
    await roleRepo.delete(id);
    expect(await roleRepo.findById(id)).toBeNull();
  });

  it('dziennik audytu: wpis bez sekretów, lista z filtrami i historia rekordu', async () => {
    const audit = new DrizzleAuditLogRepository(db);
    const entityId = randomUUID();
    await audit.append(
      auditEntry({
        staffId: adminId,
        action: 'scooter.updated',
        entityType: 'scooter',
        entityId,
        data: { changes: { variant: ['GRAFIT', 'KOBALT'] } },
      }),
    );
    await audit.append(
      auditEntry({
        staffId: adminId,
        action: 'staff.invited',
        entityType: 'staff',
        entityId: null,
        data: { invitationToken: 'abc' },
      }),
    );
    const history = await audit.forEntity('scooter', entityId);
    expect(history).toEqual([
      expect.objectContaining({ staffName: 'Piotr Mazur', data: { changes: { variant: ['GRAFIT', 'KOBALT'] } } }),
    ]);
    const list = await audit.list(parse(auditLogResource, 'entityType=staff&facets=entityType'));
    expect(list.items.map((i) => i.action)).toEqual(['staff.invited']);
    // Liczniki pola pomijają jego własny filtr, żeby szybkie filtry pokazywały wszystkie wartości. Dane startowe
    // treści (0011) mają własne wpisy systemu („Dane startowe” w historii bloków, FAQ, aktualności i danych firmy),
    // a definicje raportów z katalogu w core wpis `report_definition.created` (0013, ADR 0071).
    expect(list.facets.entityType).toEqual({
      staff: 1,
      scooter: 1,
      content_block: expect.any(Number),
      faq_item: expect.any(Number),
      news: expect.any(Number),
      company_profile: 1,
      report_definition: 6,
    });
    expect((await audit.details(list.items[0]!.id))!.data).toEqual({ invitationToken: '[REDACTED]' });
  });

  it('seed bez haseł (ADR 0084): nowe konto czeka na zaproszenie, istniejące zostaje bez zmian', async () => {
    const places = {
      city: 'Test',
      note: '',
      serviceArea: { code: 'AREA-TEST', name: 'Obszar', centerPlace: 'P-01', radiusM: 1000 },
      places: [
        { code: 'P-01', name: 'Centrum', query: '', type: 'PARKING' as const, radiusM: 100, lat: 50, lon: 18.5 },
      ],
    };
    const summary = await seedDatabase(pool, {
      places,
      fleetSize: 1,
      admin: { email: 'a@test.local', name: 'Piotr Mazur' },
      staff: [{ email: 'serwis.seed@test.local', name: 'Tomasz Nowak', role: 'Serwisant' }],
    });
    expect(summary.staffCreated).toEqual([{ email: 'serwis.seed@test.local', name: 'Tomasz Nowak', invited: true }]);
    const { rows } = await pool.query<{ email: string; hashed: boolean }>(
      `SELECT email, password_hash IS NOT NULL AS hashed FROM staff WHERE email IN ('a@test.local', 'serwis.seed@test.local')
       ORDER BY email`,
    );
    expect(rows).toEqual([
      { email: 'a@test.local', hashed: true },
      { email: 'serwis.seed@test.local', hashed: false },
    ]);
    const invitation = await inviteExistingStaff(pool, 'Serwis.Seed@test.local');
    const found = (await new DrizzleInvitationRepository(db).findByTokenHash(hashToken(invitation.token)))!;
    expect(found).toMatchObject({ staffEmail: 'serwis.seed@test.local', invitedByName: null });
    await expect(inviteExistingStaff(pool, 'a@test.local')).rejects.toThrow(
      expect.objectContaining({ code: 'STAFF_ALREADY_ACTIVATED' }),
    );
  });
});
