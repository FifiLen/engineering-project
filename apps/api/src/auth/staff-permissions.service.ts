import { StaffPermissions } from '@hulajnogi/core';
import { type Database, DrizzleStaffRepository, DrizzleStaffSessionRepository } from '@hulajnogi/db';
import { Inject, Injectable } from '@nestjs/common';
import { DB } from '../database/database.module.js';

const TTL_MS = 10_000;

/**
 * Stan dostępu operatora z krótką pamięcią podręczną w instancji (ADR 0028, ADR 0035, ADR 0080):
 * - uprawnienia z `v_staff_permissions`; widok pomija nieaktywnych operatorów, więc dezaktywacja odcina dostęp;
 * - stan rodziny sesji z tokenu (`sid`), więc wylogowanie i unieważnienie odcinają token dostępu przed jego końcem.
 *
 * Zmiana w tej instancji czyści pamięć od razu (`invalidate`, `SessionRevocations`); inne instancje widzą ją
 * najpóźniej po 10 s.
 */
@Injectable()
export class StaffPermissionsService {
  private readonly cache = new Map<string, { value: StaffAccessState; at: number }>();
  private readonly sessionCache = new Map<string, { value: StaffSessionState; at: number }>();
  private readonly staff: DrizzleStaffRepository;
  private readonly sessions: DrizzleStaffSessionRepository;

  constructor(@Inject(DB) db: Database) {
    this.staff = new DrizzleStaffRepository(db);
    this.sessions = new DrizzleStaffSessionRepository(db);
  }

  async get(staffId: string, now = Date.now()): Promise<StaffAccessState> {
    const hit = this.cache.get(staffId);
    if (hit && now - hit.at < TTL_MS) return hit.value;
    const record = await this.staff.findAuthById(staffId);
    const value: StaffAccessState = record?.active
      ? { active: true, permissions: new StaffPermissions(await this.staff.permissions(staffId)) }
      : { active: false, permissions: new StaffPermissions([]) };
    this.cache.set(staffId, { value, at: now });
    return value;
  }

  /** Stan sesji z tokenu; nieznana sesja albo sesja innego operatora jest nieaktywna. */
  async session(staffId: string, sessionId: string | undefined, now = Date.now()): Promise<StaffSessionState> {
    if (!sessionId) return { staffId, familyId: null, active: false };
    const hit = this.sessionCache.get(sessionId);
    if (hit && hit.value.staffId === staffId && now - hit.at < TTL_MS) return hit.value;
    const state = await this.sessions.familyState(sessionId, staffId, new Date(now));
    const value: StaffSessionState = { staffId, familyId: state?.familyId ?? null, active: state?.active ?? false };
    this.sessionCache.set(sessionId, { value, at: now });
    return value;
  }

  /**
   * Bez argumentu: zmiana uprawnień roli dotyczy wielu operatorów naraz. Z operatorem: jego uprawnienia i wszystkie
   * jego sesje w pamięci (sesja po `sid`, więc czyścimy po właścicielu).
   */
  invalidate(staffId?: string): void {
    if (!staffId) {
      this.cache.clear();
      this.sessionCache.clear();
      return;
    }
    this.cache.delete(staffId);
    for (const [sid, entry] of this.sessionCache) if (entry.value.staffId === staffId) this.sessionCache.delete(sid);
  }

  /** Unieważnienie jednej rodziny sesji (lista sesji w panelu), gdy właściciel nie jest znany. */
  invalidateFamily(familyId: string): void {
    for (const [sid, entry] of this.sessionCache) if (entry.value.familyId === familyId) this.sessionCache.delete(sid);
  }
}

export interface StaffAccessState {
  active: boolean;
  permissions: StaffPermissions;
}

export interface StaffSessionState {
  staffId: string;
  familyId: string | null;
  active: boolean;
}
