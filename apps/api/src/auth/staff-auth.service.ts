import {
  assessRefresh,
  auditEntry,
  DomainError,
  ensureInvitationUsable,
  ensurePasswordAcceptable,
  ensureStaffCanAttemptLogin,
  ensureTotpStepUnused,
  failedLoginAttempt,
  loginAttemptUnavailable,
  nextStepAfterPassword,
  normalizeEmail,
  refreshExpiresAt,
  SESSION_POLICY,
  STAFF_LOGIN_POLICY,
  totpCandidateSteps,
  unauthenticated,
  type StaffAuthRecord,
} from '@hulajnogi/core';
import {
  type Database,
  type DbExecutor,
  DrizzleAuditLogRepository,
  DrizzleInvitationRepository,
  DrizzleStaffRepository,
  DrizzleStaffSessionRepository,
  generateToken,
  hashToken,
} from '@hulajnogi/db';
import type { InvitationView, StaffLoginStep, StaffMe, StaffSession, TotpSetup } from '@hulajnogi/shared';
import { Inject, Injectable } from '@nestjs/common';
import { DB } from '../database/database.module.js';
import { JWT, SECRET_BOX } from './auth.tokens.js';
import type { JwtCodec } from './crypto/jwt.js';
import { passwords, type SecretBox } from './crypto/secrets.js';
import { SecurityEvents } from './security-events.service.js';
import { SessionRevocations } from './session-revocations.service.js';
import { generateTotpSecret, matchTotpStep, otpauthUrl } from './crypto/totp.js';

const MFA_TOKEN_SECONDS = 5 * 60;
/** Wystawca w aplikacji uwierzytelniającej; nazwa marki jest otwartą decyzją (CLAUDE.md). */
const TOTP_ISSUER = '[nazwa]';
/**
 * Skrót porównywany przy nieistniejącym koncie, żeby czas odpowiedzi nie zdradzał, które adresy mają
 * konto. Powstaje raz przy starcie (argon2 z losowym hasłem).
 */
const dummyHash = passwords.hash(generateToken());

export interface StaffSessionWithRefresh extends StaffSession {
  refreshToken: string;
  refreshExpiresAt: Date;
  /** Rodzina nowej sesji (wpis `staff.session_extended`); kontroler nie zwraca jej panelowi. */
  familyId: string;
}

/** Przedłużenie sesji z okna w panelu (ADR 0080): rodzina sesji z ciasteczka, którą zamyka nowa sesja. */
interface SessionExtension {
  previousFamilyId: string | null;
}

/**
 * Logowanie operatora do panelu (ADR 0019, ADR 0035): hasło, potem kod TOTP albo jego konfiguracja.
 * Sesja panelu to token dostępowy w pamięci przeglądarki i token odświeżający w ciasteczku httpOnly.
 */
@Injectable()
export class StaffAuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(JWT) private readonly jwt: JwtCodec,
    @Inject(SECRET_BOX) private readonly box: SecretBox,
    private readonly revocations: SessionRevocations,
    private readonly events: SecurityEvents,
  ) {}

  async login(email: string, password: string, remember: boolean, ip: string | null = null): Promise<StaffLoginStep> {
    const now = new Date();
    const staff = new DrizzleStaffRepository(this.db);
    const record = await staff.findAuthByEmail(normalizeEmail(email));
    let attempt: number;
    try {
      ensureStaffCanAttemptLogin(record, now, 'PASSWORD');
      attempt = await this.takeAttempt(staff, record!.id, 'PASSWORD', now);
    } catch (error) {
      // Brak konta, konto nieaktywne i zablokowane dają ten sam błąd co złe hasło (S6) i ten sam czas odpowiedzi.
      await passwords.verify(await dummyHash, password);
      // Wpis bez adresu e-mail: dziennik nie wylicza kont (ADR 0086).
      await this.signInFailed(record?.id ?? null, 'password', null, ip, error);
      throw error;
    }
    if (!(await passwords.verify(record!.passwordHash!, password))) {
      throw await this.failAttempt(staff, record!.id, attempt, 'PASSWORD', now, ip);
    }
    // Dobre hasło oddaje próbę: licznik obejmuje tylko pomyłki (hasło i kod TOTP razem).
    await staff.settleLoginAttempt(record!.id, true, null);
    return this.secondStep(staff, record!, remember, now);
  }

  /**
   * Rezerwuje próbę przed sprawdzeniem hasła albo kodu (S5, migracja 0016): równoległe żądania dostają kolejne
   * numery, a po wyczerpaniu limitu kolejne są odrzucane bez sprawdzania.
   */
  private async takeAttempt(
    staff: DrizzleStaffRepository,
    id: string,
    step: 'PASSWORD' | 'TOTP',
    now: Date,
  ): Promise<number> {
    const attempt = await staff.takeLoginAttempt(id, STAFF_LOGIN_POLICY.maxFailedAttempts, now);
    if (attempt === null) throw loginAttemptUnavailable(await staff.findAuthById(id), now, step);
    return attempt;
  }

  /**
   * Nieudana próba: ostatnia z limitu zapisuje blokadę. Wpisy `staff.sign_in_failed` i przy blokadzie `staff.locked`
   * (ADR 0086). Zwraca błąd dla klienta.
   */
  private async failAttempt(
    staff: DrizzleStaffRepository,
    id: string,
    attempt: number,
    step: 'PASSWORD' | 'TOTP',
    now: Date,
    ip: string | null,
  ): Promise<DomainError> {
    const outcome = failedLoginAttempt(attempt, step, now);
    if (outcome.lockedUntil) await staff.settleLoginAttempt(id, false, outcome.lockedUntil);
    await this.signInFailed(id, step === 'PASSWORD' ? 'password' : 'totp', attempt, ip, outcome.error);
    if (outcome.lockedUntil) {
      await this.events.system({
        action: 'staff.locked',
        entityType: 'staff',
        entityId: id,
        data: { staffId: id, lockedUntil: outcome.lockedUntil.toISOString(), ip },
      });
    }
    return outcome.error;
  }

  /** `staff.sign_in_failed`: etap, numer próby (gdy policzona) i powód odmowy z kodu błędu, bez danych logowania. */
  private signInFailed(
    staffId: string | null,
    step: 'password' | 'totp',
    attempt: number | null,
    ip: string | null,
    error: unknown,
  ): Promise<void> {
    const reason = error instanceof DomainError ? (error.details?.reason ?? error.code) : 'ERROR';
    return this.events.system({
      action: 'staff.sign_in_failed',
      entityType: 'staff',
      entityId: staffId,
      data: { ...(staffId ? { staffId } : {}), step, attempt, reason, ip },
    });
  }

  async verifyTotp(
    mfaToken: string,
    code: string,
    userAgent: string | null,
    ip: string | null = null,
    extension: SessionExtension | null = null,
  ): Promise<StaffSessionWithRefresh> {
    const now = new Date();
    const claims = this.jwt.verify(mfaToken, 'staff_mfa', now);
    const staff = new DrizzleStaffRepository(this.db);
    const record = await staff.findAuthById(claims.sub);
    let attempt: number;
    try {
      ensureStaffCanAttemptLogin(record, now, 'TOTP');
      const setup = claims.step === 'TOTP_SETUP';
      // Stan konta zmienił się między krokami (np. administrator zresetował TOTP): od nowa.
      if (!record!.totpSecretEnc || record!.totpConfirmed === setup) throw unauthenticated('LOGIN_STATE_CHANGED');
      attempt = await this.takeAttempt(staff, record!.id, 'TOTP', now);
    } catch (error) {
      await this.signInFailed(record?.id ?? null, 'totp', null, ip, error);
      throw error;
    }
    const setup = claims.step === 'TOTP_SETUP';
    const sealed = record!.totpSecretEnc!;
    const matched = matchTotpStep(this.box.decrypt(sealed, record!.id), code, totpCandidateSteps(now));
    try {
      if (matched === null) throw new Error('TOTP');
      ensureTotpStepUnused(matched, record!.totpLastStep);
    } catch {
      throw await this.failAttempt(staff, record!.id, attempt, 'TOTP', now, ip);
    }

    const reused = new DomainError('TOTP_INVALID', { reason: 'REUSED' });
    try {
      return await this.db.transaction(async (tx) => {
        const repo = new DrizzleStaffRepository(tx);
        const audit = new DrizzleAuditLogRepository(tx);
        // Krok TOTP zapisany warunkowo (S5): z dwóch równoległych żądań z tym samym kodem sesję dostaje jedno,
        // drugie wycofuje transakcję i liczy się jako nieudana próba.
        if (!(await repo.recordLogin(record!.id, now, matched))) throw reused;
        // Stary szyfrogram bez AAD zapisany w `v2` po udanym logowaniu (ADR 0086, S29).
        if (this.box.isLegacy(sealed)) {
          await repo.upgradeTotpSecret(
            record!.id,
            sealed,
            this.box.encrypt(this.box.decrypt(sealed, record!.id), record!.id),
          );
        }
        if (setup) {
          await repo.confirmTotp(record!.id, now, matched);
          await audit.append(
            auditEntry({
              staffId: record!.id,
              action: 'staff.totp_enabled',
              entityType: 'staff',
              entityId: record!.id,
              data: {},
            }),
          );
        }
        const session = await this.openSession(tx, record!.id, claims.remember === true, userAgent, now);
        if (extension) {
          // Stara rodzina zamknięta w tej samej transakcji co nowa sesja (ADR 0080); wpis z obiema rodzinami (ADR 0086).
          if (extension.previousFamilyId) {
            await new DrizzleStaffSessionRepository(tx).revokeFamily(extension.previousFamilyId, now);
          }
          await this.events.staff(tx, record!.id, {
            action: 'staff.session_extended',
            entityType: 'staff',
            entityId: record!.id,
            data: {
              previousSessionId: extension.previousFamilyId,
              sessionId: session.familyId,
              device: userAgent,
              remember: claims.remember === true,
              ip,
            },
          });
        } else {
          await audit.append(
            auditEntry({
              staffId: record!.id,
              action: 'staff.signed_in',
              entityType: 'staff',
              entityId: record!.id,
              data: { device: userAgent, remember: claims.remember === true },
            }),
          );
        }
        return session;
      });
    } catch (error) {
      if (error !== reused) throw error;
      throw await this.failAttempt(staff, record!.id, attempt, 'TOTP', now, ip);
    }
  }

  /**
   * Przedłużenie sesji z okna w panelu (ADR 0080, ICK U16): hasło i kod TOTP w jednym żądaniu, z tymi samymi limitami
   * prób i blokadą co logowanie. Nowa sesja trwa pełny okres (12 h albo 7 dni); rodzina z ciasteczka (jeśli należy do
   * tego samego operatora) zostaje zamknięta w tej samej transakcji, a jej gniazda dostają `session_extended`. Po
   * wygaśnięciu przeglądarka nie ma już ciasteczka, więc przedłużenie działa też bez niego (jak logowanie).
   */
  async reauthenticate(
    email: string,
    password: string,
    code: string,
    remember: boolean,
    refreshToken: string | undefined,
    userAgent: string | null,
    ip: string | null = null,
  ): Promise<StaffSessionWithRefresh> {
    const step = await this.login(email, password, remember, ip);
    // Operator z sesją ma potwierdzony TOTP; konfiguracja kodu to zwykłe logowanie.
    if (step.step !== 'TOTP') throw unauthenticated('LOGIN_STATE_CHANGED');
    const claims = this.jwt.verify(step.mfaToken, 'staff_mfa', new Date());
    const previous = refreshToken
      ? await new DrizzleStaffSessionRepository(this.db).findByTokenHash(hashToken(refreshToken))
      : null;
    const previousFamilyId = previous && previous.ownerId === claims.sub ? previous.familyId : null;
    const session = await this.verifyTotp(step.mfaToken, code, userAgent, ip, { previousFamilyId });
    if (previousFamilyId) {
      this.revocations.ended({ kind: 'staff-session', familyId: previousFamilyId, reason: 'session_extended' });
    }
    return session;
  }

  /** Odświeżenie z ciasteczka; dezaktywowany operator traci wszystkie sesje. */
  async refresh(
    refreshToken: string | undefined,
    userAgent: string | null,
    ip: string | null = null,
  ): Promise<StaffSessionWithRefresh> {
    if (!refreshToken) throw unauthenticated('SESSION_MISSING');
    const now = new Date();
    const sessions = new DrizzleStaffSessionRepository(this.db);
    const session = await sessions.findByTokenHash(hashToken(refreshToken));
    if (!session) throw unauthenticated('SESSION_UNKNOWN');
    const decision = assessRefresh(session, now);
    if (decision.action === 'REJECT') {
      if (decision.revokeFamily) {
        await sessions.revokeFamily(session.familyId, now);
        this.revocations.ended({ kind: 'staff-session', familyId: session.familyId, reason: 'session_revoked' });
        // Ponowne użycie zastąpionego tokenu to sygnał kradzieży (ADR 0086).
        await this.events.system({
          action: 'session.reuse_detected',
          entityType: 'staff',
          entityId: session.ownerId,
          data: { kind: 'staff', staffId: session.ownerId, familyId: session.familyId, ip },
        });
      }
      throw decision.error;
    }
    const record = await new DrizzleStaffRepository(this.db).findAuthById(session.ownerId);
    if (!record?.active) {
      await sessions.revokeAllForOwner(session.ownerId);
      this.revocations.ended({ kind: 'staff', staffId: session.ownerId, reason: 'account_inactive' });
      throw unauthenticated('STAFF_INACTIVE');
    }
    // Sesja zachowuje swój termin: odświeżanie nie przedłuża zmiany ani zapamiętanego urządzenia.
    const remaining = session.expiresAt;
    return this.db.transaction(async (tx) => {
      const token = generateToken();
      const rotated = await new DrizzleStaffSessionRepository(tx).rotate(
        session.id,
        {
          ownerId: record.id,
          familyId: session.familyId,
          tokenHash: hashToken(token),
          expiresAt: remaining,
          device: userAgent,
        },
        now,
      );
      if (!rotated) throw unauthenticated('SESSION_ROTATED');
      const remembered = await new DrizzleStaffSessionRepository(tx).remembered(rotated.id);
      return this.session(tx, record.id, rotated, token, remaining, remembered, now);
    });
  }

  async logout(refreshToken: string | undefined, ip: string | null = null): Promise<void> {
    if (!refreshToken) return;
    const session = await new DrizzleStaffSessionRepository(this.db).findByTokenHash(hashToken(refreshToken));
    if (!session) return;
    await this.db.transaction(async (tx) => {
      // Wpis tylko, gdy wylogowanie coś zamknęło (drugie wylogowanie tą samą sesją jest bez zmian).
      if ((await new DrizzleStaffSessionRepository(tx).revokeFamily(session.familyId, new Date())) === 0) return;
      await this.events.staff(tx, session.ownerId, {
        action: 'staff.signed_out',
        entityType: 'staff',
        entityId: session.ownerId,
        data: { sessionId: session.familyId, ip },
      });
    });
    // Token dostępu tej sesji przestaje działać od razu, a jej gniazda się rozłączają (ADR 0080).
    this.revocations.ended({ kind: 'staff-session', familyId: session.familyId, reason: 'session_revoked' });
  }

  async me(staffId: string, db: DbExecutor = this.db): Promise<StaffMe> {
    const staff = new DrizzleStaffRepository(db);
    const [details, permissions] = await Promise.all([staff.details(staffId), staff.permissions(staffId)]);
    if (!details) throw unauthenticated('STAFF_INACTIVE');
    return { id: details.id, name: details.name, email: details.email, roles: details.roles, permissions };
  }

  async invitation(token: string): Promise<InvitationView> {
    const invitation = await new DrizzleInvitationRepository(this.db).findByTokenHash(hashToken(token));
    ensureInvitationUsable(invitation, new Date());
    return {
      email: invitation!.staffEmail,
      name: invitation!.staffName,
      invitedByName: invitation!.invitedByName,
      expiresAt: invitation!.expiresAt.toISOString(),
    };
  }

  /** Przyjęcie zaproszenia: hasło i imię, a potem od razu konfiguracja TOTP (krok 2 z 2 na makiecie). */
  async acceptInvitation(token: string, name: string, password: string): Promise<StaffLoginStep> {
    const now = new Date();
    const invitations = new DrizzleInvitationRepository(this.db);
    const invitation = await invitations.findByTokenHash(hashToken(token));
    ensureInvitationUsable(invitation, now);
    ensurePasswordAcceptable(password, invitation!.staffEmail);
    const passwordHash = await passwords.hash(password);
    return this.db.transaction(async (tx) => {
      if (!(await new DrizzleInvitationRepository(tx).accept(invitation!.id, now))) {
        ensureInvitationUsable(null, now);
      }
      const staff = new DrizzleStaffRepository(tx);
      await staff.setPassword(invitation!.staffId, passwordHash);
      const record = (await staff.findAuthById(invitation!.staffId))!;
      if (record.name !== name) await staff.update(record.id, record.version, { name });
      await new DrizzleAuditLogRepository(tx).append(
        auditEntry({
          staffId: record.id,
          action: 'staff.invitation_accepted',
          entityType: 'staff',
          entityId: record.id,
          data: {},
        }),
      );
      return this.secondStep(staff, { ...record, totpConfirmed: false }, false, now);
    });
  }

  /** Token drugiego kroku; przy konfiguracji TOTP nowy, jeszcze niepotwierdzony sekret. */
  private async secondStep(
    staff: DrizzleStaffRepository,
    record: StaffAuthRecord,
    remember: boolean,
    now: Date,
  ): Promise<StaffLoginStep> {
    const step = nextStepAfterPassword(record.totpConfirmed);
    let totpSetup: TotpSetup | null = null;
    if (step === 'TOTP_SETUP') {
      const secret = generateTotpSecret();
      await staff.setPendingTotp(record.id, this.box.encrypt(secret, record.id));
      totpSetup = { secret, otpauthUrl: otpauthUrl(TOTP_ISSUER, record.email, secret) };
    }
    return {
      step,
      mfaToken: this.jwt.sign({ sub: record.id, typ: 'staff_mfa', step, remember }, MFA_TOKEN_SECONDS, now),
      email: record.email,
      totpSetup,
    };
  }

  private async openSession(
    tx: DbExecutor,
    staffId: string,
    remember: boolean,
    userAgent: string | null,
    now: Date,
  ): Promise<StaffSessionWithRefresh> {
    const token = generateToken();
    const expiresAt = refreshExpiresAt('STAFF', now, remember);
    const session = await new DrizzleStaffSessionRepository(tx).create({
      ownerId: staffId,
      tokenHash: hashToken(token),
      expiresAt,
      device: userAgent,
      // Lista sesji operatorów pokazuje „Zapamiętaj to urządzenie” (ADR 0076); rotacja zachowuje wartość.
      remembered: remember,
    });
    return this.session(tx, staffId, session, token, expiresAt, remember, now);
  }

  private async session(
    tx: DbExecutor,
    staffId: string,
    row: { id: string; familyId: string },
    refreshToken: string,
    refreshExpiresAt: Date,
    remembered: boolean,
    now: Date,
  ): Promise<StaffSessionWithRefresh> {
    return {
      accessToken: this.jwt.sign({ sub: staffId, typ: 'staff', sid: row.id }, SESSION_POLICY.accessTokenSeconds, now),
      expiresInSeconds: SESSION_POLICY.accessTokenSeconds,
      staff: await this.me(staffId, tx),
      sessionExpiresAt: refreshExpiresAt.toISOString(),
      remembered,
      refreshToken,
      refreshExpiresAt,
      familyId: row.familyId,
    };
  }
}
