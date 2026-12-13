import { auditEntry, systemAuditEntry, type SecurityAuditAction } from '@hulajnogi/core';
import { type Database, type DbExecutor, DrizzleAuditLogRepository } from '@hulajnogi/db';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { DB } from '../database/database.module.js';

/** Wpis zdarzenia bezpieczeństwa (ADR 0086): akcja z listy w core, obiekt i dane bez sekretów. */
export interface SecurityEvent {
  action: SecurityAuditAction;
  entityType: 'staff' | 'user';
  entityId: string | null;
  data: Record<string, unknown>;
}

/**
 * Zdarzenia bezpieczeństwa w dzienniku audytu (ADR 0086, S15): nieudane logowanie, blokada, ponowne użycie tokenu
 * odświeżającego, wyczerpanie prób kodu SMS (aktor `SYSTEM`) i wylogowanie operatora (aktor `STAFF`).
 *
 * Wpis o odmowie powstaje osobno od żądania, bo odpowiedzią jest błąd, a nie zmiana danych. Błąd zapisu wpisu nie
 * zmienia odpowiedzi (trafia do logu jako `error`). Każde zdarzenie idzie też do logu jako `warn`, więc zostaje
 * widoczne przy `LOG_LEVEL=warn`; log ma tylko akcję, obiekt i adres, bez adresu e-mail i numeru telefonu.
 */
@Injectable()
export class SecurityEvents {
  private readonly logger = new Logger('SecurityEvents');

  constructor(@Inject(DB) private readonly db: Database) {}

  /** Zdarzenie systemu: odmowa albo wykryty sygnał, bez zalogowanego autora. */
  async system(event: SecurityEvent): Promise<void> {
    this.warn(event);
    try {
      await new DrizzleAuditLogRepository(this.db).appendSystem(systemAuditEntry(event));
    } catch (error) {
      this.logger.error(`Nie zapisano zdarzenia ${event.action} w dzienniku audytu: ${(error as Error).name}`);
    }
  }

  /** Zdarzenie operatora (wylogowanie) w transakcji zmiany, której dotyczy. */
  async staff(tx: DbExecutor, staffId: string, event: SecurityEvent): Promise<void> {
    this.warn(event);
    await new DrizzleAuditLogRepository(tx).append(auditEntry({ staffId, ...event }));
  }

  private warn(event: SecurityEvent): void {
    const ip = typeof event.data.ip === 'string' ? event.data.ip : '-';
    this.logger.warn(`${event.action} ${event.entityType}:${event.entityId ?? '-'} ip=${ip}`);
  }
}
