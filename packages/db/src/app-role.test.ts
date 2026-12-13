/**
 * Rola bazy aplikacji (migracja 0015, ADR 0083): API działa bez superużytkownika i bez prawa zmiany schematu,
 * tabele tylko do dopisywania odrzucają zmianę i usunięcie, a procedury z DDL działają przez SECURITY DEFINER.
 * Test łączy się jako właściciel z `role=hulajnogi_app` w parametrze `options`, tak jak testy API. Każde
 * uruchomienie tworzy tymczasową bazę i usuwa ją na końcu.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from './migrator.js';
import { rethrowDatabaseRule } from './repositories/errors.js';
import { SECURITY_AUDIT_ACTIONS } from '@hulajnogi/core';

const adminUrl = process.env.DATABASE_URL;
const dbName = `hulajnogi_app_role_${randomUUID().slice(0, 8)}`;

async function failure(query: Promise<unknown>): Promise<string | undefined> {
  try {
    await query;
  } catch (error) {
    try {
      rethrowDatabaseRule(error);
    } catch (mapped) {
      return (mapped as { code?: string }).code ?? (error as { code?: string }).code;
    }
  }
  return undefined;
}

describe.skipIf(!adminUrl)('rola bazy aplikacji (migracja 0015)', () => {
  let admin: Pool;
  let owner: Pool;
  let app: Pool;

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${dbName}`;
    owner = new Pool({ connectionString: url.toString() });
    owner.on('error', () => undefined);
    await runMigrations(owner);
    url.searchParams.set('options', '-c role=hulajnogi_app');
    app = new Pool({ connectionString: url.toString() });
    app.on('error', () => undefined);
  });

  afterAll(async () => {
    await app?.end();
    await owner?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });

  it('nie jest superużytkownikiem i nie zmienia schematu', async () => {
    const { rows } = await app.query<{ su: string; who: string }>(
      `SELECT current_setting('is_superuser') AS su, current_user AS who`,
    );
    expect(rows[0]).toEqual({ su: 'off', who: 'hulajnogi_app' });
    // 42501 = insufficient_privilege
    expect(await failure(app.query('CREATE TABLE public.intruder (id int)'))).toBe('42501');
    expect(await failure(app.query('CREATE SCHEMA intruder'))).toBe('42501');
    expect(await failure(app.query('DROP TABLE users'))).toBe('42501');
    expect(await failure(app.query(`SELECT * FROM schema_migrations`))).toBe('42501');
  });

  it('czyta i zmienia dane przez zwykłe tabele i widoki', async () => {
    await expect(app.query('SELECT count(*) FROM v_audit_log')).resolves.toBeDefined();
    await expect(app.query(`UPDATE scooters SET status = status WHERE false`)).resolves.toBeDefined();
  });

  it('fn_audit_is_security zna te same akcje co SECURITY_AUDIT_ACTIONS w core, widok ma kolumnę security', async () => {
    const actions = [...SECURITY_AUDIT_ACTIONS, 'staff.updated', 'session.revoked', 'customer.blocked'];
    const { rows } = await app.query<{ action: string; security: boolean }>(
      `SELECT a AS action, fn_audit_is_security(a) AS security FROM unnest($1::text[]) AS a`,
      [actions],
    );
    expect(rows.filter((r) => r.security).map((r) => r.action)).toEqual([...SECURITY_AUDIT_ACTIONS]);
    await expect(app.query('SELECT security FROM v_audit_log LIMIT 1')).resolves.toBeDefined();
  });

  it('dziennik audytu i księga portfela tylko do dopisywania', async () => {
    await app.query(
      `INSERT INTO audit_log (actor, action, entity_type, data) VALUES ('SYSTEM', 'test.app_role', 'test', '{}')`,
    );
    expect(await failure(app.query(`UPDATE audit_log SET action = 'x'`))).toBe('42501');
    expect(await failure(app.query(`DELETE FROM audit_log`))).toBe('42501');
    expect(await failure(app.query(`TRUNCATE audit_log`))).toBe('42501');
    expect(await failure(app.query(`DELETE FROM wallet_ledger`))).toBe('42501');
    expect(
      await failure(
        app.query(`INSERT INTO scooter_status_history (scooter_id, status, online, valid_from)
      SELECT id, status, online, now() FROM scooters LIMIT 1`),
      ),
    ).toBe('42501');
    // Wyzwalacz chroni dziennik także przed właścicielem.
    expect(await failure(owner.query(`UPDATE audit_log SET action = 'x'`))).toBe('AUDIT_LOG_APPEND_ONLY');
    expect(await failure(owner.query(`DELETE FROM audit_log`))).toBe('AUDIT_LOG_APPEND_ONLY');
    expect(await failure(owner.query(`TRUNCATE audit_log`))).toBe('AUDIT_LOG_APPEND_ONLY');
  });

  it('procedury partycji telemetrii działają z uprawnieniami właściciela', async () => {
    const { rows } = await app.query<{ created_count: number }>(
      `CALL sp_ensure_telemetry_partitions(current_date + 400, 2, NULL)`,
    );
    expect(rows[0]!.created_count).toBe(2);
    await expect(app.query(`CALL sp_purge_telemetry(30, NULL)`)).resolves.toBeDefined();
  });

  it('kolejka pg-boss ma schemat roli aplikacji', async () => {
    const { rows } = await owner.query<{ owner: string }>(
      `SELECT pg_get_userbyid(nspowner) AS owner FROM pg_namespace WHERE nspname = 'pgboss'`,
    );
    expect(rows[0]?.owner).toBe('hulajnogi_app');
    await expect(app.query('CREATE TABLE pgboss.probe (id int)')).resolves.toBeDefined();
  });
});
