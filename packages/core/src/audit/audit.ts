/**
 * Dziennik audytu (ADR 0028): każdy zapis operatora w panelu zapisuje autora, akcję, obiekt i zmienione
 * pola. Wpis powstaje w tej samej transakcji co zmiana, więc nie ma zmiany bez wpisu.
 */

/** Akcja w postaci `obiekt.czynność`, np. `scooter.updated`, `role.permissions_changed`. */
export const AUDIT_ACTION_PATTERN = /^[a-z_]+\.[a-z_]+$/;

export interface AuditEntry {
  staffId: string;
  action: string;
  entityType: string;
  entityId: string | null;
  data: Record<string, unknown>;
}

/** Zmiana pola: wartość przed i po. */
export type FieldChange = [before: unknown, after: unknown];

/**
 * Pola, których wartości nigdy nie trafiają do dziennika. Zmianę takiego pola zapisujemy jako fakt
 * (`[REDACTED]` po obu stronach), np. „zmieniono hasło”.
 */
const SECRET_FIELD = /(password|secret|token|hash)/i;
export const REDACTED = '[REDACTED]';

/**
 * Pola zmienione między stanem przed i po zapisie. Porównuje tylko pola obecne w `after` (zapis
 * częściowy), pomija `version` i `updatedAt`, a daty porównuje po wartości.
 */
export function diffForAudit(before: object, after: object): Record<string, FieldChange> {
  const changes: Record<string, FieldChange> = {};
  const previous = before as Readonly<Record<string, unknown>>;
  for (const [field, next] of Object.entries(after)) {
    if (field === 'version' || field === 'updatedAt' || next === undefined) continue;
    const prev = previous[field];
    if (sameValue(prev, next)) continue;
    changes[field] = SECRET_FIELD.test(field) ? [REDACTED, REDACTED] : [normalize(prev), normalize(next)];
  }
  return changes;
}

/**
 * Dane wpisu bez sekretów: dane wejściowe akcji (np. notatka blokady) przechodzą przez ten sam filtr, na każdym
 * poziomie obiektów i tablic (ADR 0086, S29).
 */
export function redactSecrets(data: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return redactObject(data);
}

function redactObject(data: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, SECRET_FIELD.test(k) ? REDACTED : redactValue(v)]),
  );
}

function redactValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(redactValue);
  if (value !== null && typeof value === 'object') return redactObject(value as Record<string, unknown>);
  return value ?? null;
}

/**
 * Zdarzenia bezpieczeństwa w dzienniku audytu (ADR 0086, S15). Ta sama lista jest w `fn_audit_is_security`
 * (migracja 0018, kolumna `security` widoku `v_audit_log`); zgodność pilnuje test bazy.
 */
export const SECURITY_AUDIT_ACTIONS = [
  'staff.sign_in_failed',
  'staff.locked',
  'staff.signed_out',
  'staff.session_extended',
  'session.reuse_detected',
  'customer.otp_exhausted',
] as const;
export type SecurityAuditAction = (typeof SECURITY_AUDIT_ACTIONS)[number];

/** Okno i próg grupy „Zdarzenia bezpieczeństwa” w „Wymaga uwagi” na pulpicie (`audit.read`). */
export const SECURITY_EVENTS_WINDOW_HOURS = 24;
export const SECURITY_EVENTS_ATTENTION_THRESHOLD = 20;

/** Grupa pojawia się w „Wymaga uwagi” dopiero, gdy liczba zdarzeń z okna przekroczy próg. */
export const securityEventsNeedAttention = (count: number): boolean => count > SECURITY_EVENTS_ATTENTION_THRESHOLD;

/**
 * Numer telefonu w zdarzeniu bezpieczeństwa: tylko trzy ostatnie cyfry (jak `phone_last3` listy kodów SMS), bo wpis
 * o nieudanej próbie nie może wyliczać kont.
 */
export const phoneLast3 = (phone: string): string => phone.slice(-3);

export function auditEntry(entry: AuditEntry): AuditEntry {
  if (!AUDIT_ACTION_PATTERN.test(entry.action)) throw new Error(`Niepoprawna akcja audytu: ${entry.action}`);
  return { ...entry, data: redactSecrets(entry.data) };
}

/** Wpis systemu bez operatora (`actor = SYSTEM`, ADR 0055): zgłoszenia automatyczne, automatyczne `MAINTENANCE`. */
export type SystemAuditEntry = Omit<AuditEntry, 'staffId'>;

export function systemAuditEntry(entry: SystemAuditEntry): SystemAuditEntry {
  if (!AUDIT_ACTION_PATTERN.test(entry.action)) throw new Error(`Niepoprawna akcja audytu: ${entry.action}`);
  return { ...entry, data: redactSecrets(entry.data) };
}

function normalize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalize);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v)]));
  }
  return value ?? null;
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}
