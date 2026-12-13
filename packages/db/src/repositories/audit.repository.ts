import type { AuditEntry, AuditLogRepository, SystemAuditEntry } from '@hulajnogi/core';
import {
  auditLogResource,
  type AuditLogDetails,
  type AttentionSecurityEvent,
  type AuditLogListItem,
  type ListQuery,
  type ListResponse,
} from '@hulajnogi/shared';
import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import { runListQuery, type ListSource } from '../admin/list-query.js';
import type { DbExecutor } from '../client.js';
import { auditLog, staff, vAuditLog } from '../schema/schema.js';

type AuditField = keyof typeof auditLogResource.fields;

const listSource: ListSource<AuditField> = {
  from: vAuditLog,
  id: vAuditLog.id,
  columns: {
    id: vAuditLog.id,
    createdAt: vAuditLog.createdAt,
    staffId: vAuditLog.staffId,
    staffName: vAuditLog.staffName,
    staffEmail: vAuditLog.staffEmail,
    action: vAuditLog.action,
    entityType: vAuditLog.entityType,
    entityId: vAuditLog.entityId,
    actor: vAuditLog.actor,
    security: vAuditLog.security,
  },
};

/** Dziennik audytu (tylko do dopisywania; ADR 0028). Wpis powstaje w transakcji zapisu, którego dotyczy. */
export class DrizzleAuditLogRepository implements AuditLogRepository {
  constructor(private readonly db: DbExecutor) {}

  async append(entry: AuditEntry): Promise<void> {
    await this.db.insert(auditLog).values(entry);
  }

  /** Wpis systemu bez operatora (`actor = SYSTEM`, ADR 0055); wpis z `systemAuditEntry` w core. */
  async appendSystem(entry: SystemAuditEntry): Promise<void> {
    await this.db.insert(auditLog).values({ ...entry, staffId: null, actor: 'SYSTEM' });
  }

  list(query: ListQuery): Promise<ListResponse<AuditLogListItem>> {
    return runListQuery<AuditField, AuditLogListItem>(this.db, auditLogResource, listSource, query);
  }

  async details(id: number): Promise<AuditLogDetails | null> {
    const [row] = await this.db
      .select({ ...listSource.columns, data: vAuditLog.data })
      .from(vAuditLog)
      .where(eq(vAuditLog.id, id));
    return (row as unknown as AuditLogDetails | undefined) ?? null;
  }

  /** Ostatnie wpisy jednej akcji, od najnowszego (np. „Ostatnie polecenia” symulatora, ADR 0059). */
  async forAction(action: string, limit = 10): Promise<AuditLogDetails[]> {
    const rows = await this.db
      .select({ ...listSource.columns, data: vAuditLog.data })
      .from(vAuditLog)
      .where(eq(vAuditLog.action, action))
      .orderBy(desc(vAuditLog.createdAt), desc(vAuditLog.id))
      .limit(limit);
    return rows as unknown as AuditLogDetails[];
  }

  /**
   * Zdarzenia bezpieczeństwa od `since` (ADR 0086): liczba i najnowsze wpisy do grupy pulpitu. Zapytanie na tabeli
   * z tym samym warunkiem co indeks częściowy `audit_log_security_created_at` (migracja 0018).
   */
  async securityEvents(since: Date, limit: number): Promise<{ count: number; items: AttentionSecurityEvent[] }> {
    const where = and(sql`fn_audit_is_security(${auditLog.action})`, gte(auditLog.createdAt, since));
    const [[total], rows] = await Promise.all([
      this.db.select({ value: count() }).from(auditLog).where(where),
      this.db
        .select({
          auditId: auditLog.id,
          action: auditLog.action,
          staffId: auditLog.staffId,
          staffName: staff.name,
          ip: sql<string | null>`${auditLog.data} ->> 'ip'`,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .leftJoin(staff, eq(staff.id, auditLog.staffId))
        .where(where)
        .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
        .limit(limit),
    ]);
    return {
      count: total?.value ?? 0,
      items: rows.map((r) => ({ ...r, auditId: Number(r.auditId), createdAt: r.createdAt.toISOString() })),
    };
  }

  /** Historia zmian rekordu do karty w formularzu, od najnowszej. */
  async forEntity(entityType: string, entityId: string, limit = 20): Promise<AuditLogDetails[]> {
    const rows = await this.db
      .select({ ...listSource.columns, data: vAuditLog.data })
      .from(vAuditLog)
      .where(and(eq(vAuditLog.entityType, entityType), eq(vAuditLog.entityId, entityId)))
      .orderBy(desc(vAuditLog.createdAt), desc(vAuditLog.id))
      .limit(limit);
    return rows as unknown as AuditLogDetails[];
  }
}
