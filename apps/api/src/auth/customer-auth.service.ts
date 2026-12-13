import {
  assessRefresh,
  customerNextStep,
  DOCUMENT_CONSENTS,
  DomainError,
  ensureCanIssueOtp,
  ensureConsentRevocable,
  ensurePhoneSupported,
  ensureRegistrationComplete,
  failedOtpAttempt,
  normalizePhone,
  notFound,
  OTP_POLICY,
  otpExpiresAt,
  otpIssueRefused,
  otpUnavailableError,
  phoneLast3,
  refreshExpiresAt,
  remainingOtpCodes,
  SESSION_POLICY,
  unauthenticated,
  type CurrentDocument,
  type CustomerRecord,
  type NewSession,
} from '@hulajnogi/core';
import {
  currentMinUserAge,
  type Database,
  type DbExecutor,
  DrizzleConsentRepository,
  DrizzleCustomerRepository,
  DrizzleCustomerSessionRepository,
  DrizzleLegalDocumentRepository,
  DrizzleOtpRepository,
  generateToken,
  hashToken,
} from '@hulajnogi/db';
import type {
  CustomerSession,
  CustomerTokens,
  LegalDocumentView,
  MeResponse,
  OtpRequestResult,
  ProfileUpdate,
  Registration,
} from '@hulajnogi/shared';
import { Inject, Injectable } from '@nestjs/common';
import { CONFIG, type AppConfig } from '../config.js';
import { DB } from '../database/database.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { JWT, OTP_CODES } from './auth.tokens.js';
import type { JwtCodec } from './crypto/jwt.js';
import type { OtpCodes } from './crypto/secrets.js';
import { SmsGateway } from './sms.gateway.js';
import { SecurityEvents } from './security-events.service.js';
import { SessionRevocations } from './session-revocations.service.js';

const HOUR_MS = 60 * 60 * 1000;

/** Urządzenie z żądania logowania do listy sesji w panelu (ADR 0076). */
export interface SessionDevice {
  device?: string | null;
  platform?: NewSession['platform'];
  appVersion?: string | null;
}

/**
 * Konto klienta w aplikacji (ADR 0019, ADR 0035): kod SMS, sesje z rotacją tokenu, rejestracja
 * i zgody na obowiązujące wersje dokumentów. Reguły z packages/core, dane z repozytoriów packages/db.
 */
@Injectable()
export class CustomerAuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(JWT) private readonly jwt: JwtCodec,
    @Inject(OTP_CODES) private readonly codes: OtpCodes,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly sms: SmsGateway,
    private readonly notifications: NotificationsService,
    private readonly revocations: SessionRevocations,
    private readonly events: SecurityEvents,
  ) {}

  async requestOtp(rawPhone: string): Promise<OtpRequestResult> {
    const now = new Date();
    const phone = normalizePhone(rawPhone);
    ensurePhoneSupported(phone, this.config.SMS_ALLOWED_PREFIXES);
    const otp = new DrizzleOtpRepository(this.db);
    const issued = await otp.issuedSince(phone, new Date(now.getTime() - HOUR_MS));
    ensureCanIssueOtp(issued, now);
    const code = this.codes.generate();
    // Treść z szablonu `login_code` (kanał SMS) edytowanego w panelu (ADR 0058); kod jest jedyną zmienną. Szablon
    // renderujemy przed zapisem kodu: brak szablonu albo błąd treści nie zużywa limitu kodów klienta.
    const text = await this.sms.render('login_code', { code });
    // Cel kodu na liście Kody SMS (ADR 0076): rejestracja, gdy numer nie ma jeszcze konta.
    const purpose = (await new DrizzleCustomerRepository(this.db).findByPhone(phone)) ? 'LOGIN' : 'REGISTER';
    // Przerwę i limit na godzinę sprawdza też baza przy zapisie, pod blokadą numeru (S6): z równoległych żądań na
    // ten sam numer kod zapisuje i SMS wysyła tylko jedno, a reszta dostaje błąd jak przy sprawdzeniu wyżej.
    const id = await otp.issue(phone, this.codes.hash(phone, code), otpExpiresAt(now), purpose, now, {
      cooldownSeconds: OTP_POLICY.resendCooldownSeconds,
      maxPerHour: OTP_POLICY.maxCodesPerHour,
    });
    if (id === null) throw otpIssueRefused(await otp.issuedSince(phone, new Date(now.getTime() - HOUR_MS)), now);
    await this.sms.deliver(phone, text);
    return {
      phone,
      expiresInSeconds: OTP_POLICY.ttlSeconds,
      resendInSeconds: OTP_POLICY.resendCooldownSeconds,
      remainingCodes: remainingOtpCodes([...issued, now], now),
    };
  }

  async verifyOtp(
    rawPhone: string,
    code: string,
    device: SessionDevice,
    ip: string | null = null,
  ): Promise<CustomerSession> {
    const now = new Date();
    const phone = normalizePhone(rawPhone);
    const otp = new DrizzleOtpRepository(this.db);
    const latest = await otp.findLatest(phone);
    if (!latest) throw new DomainError('OTP_EXPIRED');
    // Próba jest liczona w bazie przed porównaniem kodu (S5): równoległe żądania dostają kolejne numery prób,
    // więc w oknie kodu da się sprawdzić najwyżej `maxAttempts` kodów.
    const attempt = await otp.takeAttempt(latest.id, OTP_POLICY.maxAttempts, now);
    if (attempt === null) throw otpUnavailableError(await otp.findLatest(phone));
    if (!this.codes.matches(phone, code, latest.codeHash)) {
      const error = failedOtpAttempt(attempt);
      // Ostatnia próba kodu: wpis z trzema ostatnimi cyframi numeru, bez całego numeru (ADR 0086).
      if (error.code === 'OTP_ATTEMPTS_EXCEEDED') {
        const user = await new DrizzleCustomerRepository(this.db).findByPhone(phone);
        await this.events.system({
          action: 'customer.otp_exhausted',
          entityType: 'user',
          entityId: user?.id ?? null,
          data: { ...(user ? { userId: user.id } : {}), phoneLast3: phoneLast3(phone), attempt, ip },
        });
      }
      throw error;
    }
    // Dwa równoległe potwierdzenia tego samego kodu: zalogowane zostaje tylko jedno.
    if (!(await otp.consume(latest.id, now))) throw new DomainError('OTP_EXPIRED');

    return this.db.transaction(async (tx) => {
      const { record, created } = await new DrizzleCustomerRepository(tx).createOrGet(phone);
      const tokens = await this.openSession(tx, record.id, device, now);
      return { ...tokens, me: await this.me(record.id, tx), created };
    });
  }

  /** Rotacja tokenu odświeżającego; ponowne użycie zastąpionego tokenu unieważnia całą rodzinę. */
  async refresh(
    refreshToken: string,
    device: Omit<SessionDevice, 'device'> = {},
    ip: string | null = null,
  ): Promise<CustomerTokens> {
    const now = new Date();
    const sessions = new DrizzleCustomerSessionRepository(this.db);
    const session = await sessions.findByTokenHash(hashToken(refreshToken));
    if (!session) throw unauthenticated('SESSION_UNKNOWN');
    const decision = assessRefresh(session, now);
    if (decision.action === 'REJECT') {
      // Poza transakcją: unieważnienie rodziny musi zostać zapisane mimo błędu odpowiedzi.
      if (decision.revokeFamily) {
        await sessions.revokeFamily(session.familyId, now);
        this.revocations.ended({ kind: 'customer-session', familyId: session.familyId, reason: 'session_revoked' });
        await this.events.system({
          action: 'session.reuse_detected',
          entityType: 'user',
          entityId: session.ownerId,
          data: { kind: 'customer', userId: session.ownerId, familyId: session.familyId, ip },
        });
      }
      throw decision.error;
    }
    return this.db.transaction(async (tx) => {
      const token = generateToken();
      const rotated = await new DrizzleCustomerSessionRepository(tx).rotate(
        session.id,
        {
          ownerId: session.ownerId,
          familyId: session.familyId,
          tokenHash: hashToken(token),
          expiresAt: refreshExpiresAt('CUSTOMER', now),
          // Bez danych urządzenia w żądaniu następca dziedziczy je po poprzedniku (repozytorium sesji).
          device: null,
          platform: device.platform,
          appVersion: device.appVersion,
        },
        now,
      );
      if (!rotated) throw unauthenticated('SESSION_ROTATED');
      // Tokeny push należą do sesji (ADR 0058): przechodzą do następcy, żeby wylogowanie i lista w panelu je widziały.
      await this.notifications.moveSessionTokens(tx, session.id, rotated.id);
      return this.tokens(session.ownerId, rotated.id, token, now);
    });
  }

  /**
   * Wylogowanie z tego urządzenia: unieważnia rodzinę sesji tokenu i usuwa jej tokeny push (ADR 0058). Sesja zostaje
   * w bazie z `revoked_at`, więc `ON DELETE CASCADE` z `push_tokens.session_id` tu nie działa.
   */
  async logout(refreshToken: string): Promise<void> {
    const session = await new DrizzleCustomerSessionRepository(this.db).findByTokenHash(hashToken(refreshToken));
    if (!session) return;
    await this.db.transaction(async (tx) => {
      await new DrizzleCustomerSessionRepository(tx).revokeFamily(session.familyId, new Date());
      await this.notifications.forgetSessionFamily(tx, session.familyId);
    });
    this.revocations.ended({ kind: 'customer-session', familyId: session.familyId, reason: 'session_revoked' });
  }

  async me(userId: string, db: DbExecutor = this.db): Promise<MeResponse> {
    const record = await new DrizzleCustomerRepository(db).findById(userId);
    if (!record || record.status === 'DELETED') throw unauthenticated('USER_DELETED');
    const consents = new DrizzleConsentRepository(db);
    const [statuses, pending, details, minUserAge] = await Promise.all([
      consents.statuses(userId),
      consents.pendingDocuments(userId),
      new DrizzleCustomerRepository(db).details(userId),
      currentMinUserAge(db),
    ]);
    return {
      id: record.id,
      phone: record.phone!,
      name: record.name,
      email: record.email,
      status: record.status,
      blockedReason: details?.blockedReason ?? null,
      nextStep: customerNextStep(record, statuses),
      pendingDocuments: pending,
      marketingConsent: statuses.some((s) => s.type === 'MARKETING' && s.isCurrent),
      minUserAge,
    };
  }

  /** Ekran danych z makiety `konto-dane`: imię, e-mail, wiek, zgody na dokumenty i dobrowolna marketingowa. */
  async register(userId: string, input: Registration): Promise<MeResponse> {
    const now = new Date();
    return this.db.transaction(async (tx) => {
      const record = await this.activeCustomer(tx, userId);
      const consents = new DrizzleConsentRepository(tx);
      const documents = await this.acceptedDocuments(consents, input.acceptedVersionIds);
      ensureRegistrationComplete({
        name: input.name,
        ageConfirmed: input.ageConfirmed,
        acceptedDocuments: documents.map((d) => d.consentType),
      });
      await this.saveProfile(tx, record, { name: input.name, email: input.email });
      // Źródło zgody na liście Zgody (ADR 0076): rejestracja.
      for (const doc of documents) await consents.accept(userId, doc.consentType, doc, 'REGISTRATION');
      await consents.accept(userId, 'AGE', null, 'REGISTRATION');
      if (input.marketing) await consents.accept(userId, 'MARKETING', null, 'REGISTRATION');
      else await consents.revoke(userId, 'MARKETING', now);
      return this.me(userId, tx);
    });
  }

  /** Akceptacja nowych wersji dokumentów (ekran `konto-nowa-wersja`). */
  async acceptDocuments(userId: string, versionIds: readonly string[]): Promise<MeResponse> {
    return this.db.transaction(async (tx) => {
      await this.activeCustomer(tx, userId);
      const consents = new DrizzleConsentRepository(tx);
      const documents = await this.acceptedDocuments(consents, versionIds);
      for (const doc of documents) await consents.accept(userId, doc.consentType, doc, 'APP');
      return this.me(userId, tx);
    });
  }

  async updateProfile(userId: string, input: ProfileUpdate): Promise<MeResponse> {
    const now = new Date();
    return this.db.transaction(async (tx) => {
      const record = await this.activeCustomer(tx, userId);
      await this.saveProfile(tx, record, { name: input.name, email: input.email });
      const consents = new DrizzleConsentRepository(tx);
      if (input.marketing === true) await consents.accept(userId, 'MARKETING', null, 'APP');
      if (input.marketing === false) {
        ensureConsentRevocable('MARKETING');
        await consents.revoke(userId, 'MARKETING', now);
      }
      return this.me(userId, tx);
    });
  }

  async legalDocument(slug: string): Promise<LegalDocumentView> {
    const version = await new DrizzleLegalDocumentRepository(this.db).published(slug);
    if (!version) throw notFound('legalDocument', slug);
    return {
      slug,
      title: version.title,
      versionNo: version.versionNo,
      bodyMd: version.bodyMd,
      publishedAt: version.publishedAt.toISOString(),
    };
  }

  private async openSession(tx: DbExecutor, userId: string, device: SessionDevice, now: Date): Promise<CustomerTokens> {
    const token = generateToken();
    const session = await new DrizzleCustomerSessionRepository(tx).create({
      ownerId: userId,
      tokenHash: hashToken(token),
      expiresAt: refreshExpiresAt('CUSTOMER', now),
      device: device.device ?? null,
      platform: device.platform ?? null,
      appVersion: device.appVersion ?? null,
    });
    return this.tokens(userId, session.id, token, now);
  }

  private tokens(userId: string, sessionId: string, refreshToken: string, now: Date): CustomerTokens {
    return {
      accessToken: this.jwt.sign(
        { sub: userId, typ: 'customer', sid: sessionId },
        SESSION_POLICY.accessTokenSeconds,
        now,
      ),
      refreshToken,
      expiresInSeconds: SESSION_POLICY.accessTokenSeconds,
    };
  }

  /** Zablokowany klient widzi ekran blokady, ale nie zmienia danych ani zgód. */
  private async activeCustomer(tx: DbExecutor, userId: string): Promise<CustomerRecord> {
    const record = await new DrizzleCustomerRepository(tx).findById(userId);
    if (!record || record.status === 'DELETED') throw unauthenticated('USER_DELETED');
    if (record.status === 'BLOCKED') throw new DomainError('ACCOUNT_BLOCKED');
    return record;
  }

  private async saveProfile(
    tx: DbExecutor,
    record: CustomerRecord,
    changes: { name?: string; email?: string | null },
  ): Promise<void> {
    if (changes.name === undefined && changes.email === undefined) return;
    // Klient edytuje własne dane, więc wersja z bazy (a nie z formularza) wystarcza.
    if (!(await new DrizzleCustomerRepository(tx).updateProfile(record.id, record.version, changes))) {
      throw new DomainError('CONFLICT');
    }
  }

  /**
   * Obowiązujące dokumenty ze zgodą, których wersje klient zaakceptował. Identyfikator wersji, która
   * nie obowiązuje (klient czytał ekran sprzed publikacji), kończy się `DOCUMENT_VERSION_OUTDATED`.
   */
  private async acceptedDocuments(consents: DrizzleConsentRepository, versionIds: readonly string[]) {
    const current: CurrentDocument[] = [];
    for (const type of DOCUMENT_CONSENTS) {
      const doc = await consents.currentDocument(type);
      if (doc) current.push(doc);
    }
    const stale = versionIds.find((id) => !current.some((d) => d.versionId === id));
    if (stale) throw new DomainError('DOCUMENT_VERSION_OUTDATED', { versionId: stale });
    return current.filter((d) => versionIds.includes(d.versionId));
  }
}
