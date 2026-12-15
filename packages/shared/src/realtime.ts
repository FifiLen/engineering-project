/**
 * Zdarzenia Socket.IO (ADR 0012, arc42 §8.7). Stan źródłowy zawsze można pobrać przez REST;
 * zdarzenia tylko przyspieszają odświeżenie.
 */
import type { CommandView, FleetStatus } from './admin/fleet.js';
import type { RentalListItem } from './admin/rentals.js';
import type { ContentClient } from './content/sections.js';
import type { DataExportState } from './data-export.js';
import type { DocumentFileLink, DocumentFormat, DocumentType, JobStatus } from './documents.js';
import type { NotificationView } from './notifications.js';
import type { ReportRunView } from './reports.js';
import type { PaymentPurpose, PaymentStatus, WalletSummary } from './payments.js';
import type { RentalView } from './rentals.js';
import type { ServiceTaskStatus, ServiceTaskType, TaskPriority } from './service.js';
import type { SimulatorResult, SimulatorStatusView } from './simulator.js';
import type { AutoTicketKind, TicketSource, TicketStatus } from './tickets.js';

/** Pokój panelu z pozycjami całej floty. */
export const FLEET_ROOM = 'fleet';
/** Pokój panelu ze zmianami przejazdów (lista, szczegóły); wymaga `rentals.read` (ADR 0036). */
export const RENTALS_ROOM = 'rentals';
/**
 * Część pokoju `rentals` z danymi klienta (S11): gniazdo z `users.read` dołącza do obu pokoi przy `rentals.subscribe`.
 * Serwer wysyła pełny wiersz tu, a do reszty pokoju `rentals` wiersz bez imienia, nazwiska i telefonu, jak REST.
 */
export const RENTALS_CUSTOMER_DATA_ROOM = 'rentals:customer-data';
/** Pokój panelu ze zmianami zgłoszeń; wymaga `tickets.read` (ADR 0055). */
export const TICKETS_ROOM = 'tickets';
/** Pokój panelu ze zmianami zadań serwisowych; wymaga `service.read`. */
export const SERVICE_ROOM = 'service';
/** Pokój panelu ze zmianami płatności (lista, szczegóły); wymaga `payments.read` (grupa 16 iteracji 9). */
export const PAYMENTS_ROOM = 'payments';
/** Pokój panelu ze stanem i wynikami poleceń symulatora; wymaga `simulator.manage` (ADR 0059). */
export const SIMULATOR_ROOM = 'simulator';
/** Pokój klienta: jego przejazdy na wszystkich urządzeniach (ADR 0012). */
export const userRoom = (userId: string): string => `user:${userId}`;
/**
 * Pokój operatora: jego wydruki (`document.ready`) i raporty (`report.ready`); gniazdo operatora dołącza przy
 * połączeniu (ADR 0066, ADR 0071).
 */
export const staffRoom = (staffId: string): string => `staff:${staffId}`;
/**
 * Pokój rodziny sesji operatora albo klienta (ADR 0080): unieważnienie jednej sesji rozłącza tylko jej gniazda.
 * Rodzina, a nie `sid` z tokenu, bo rotacja tokenu odświeżającego tworzy nowy wiersz sesji w tej samej rodzinie.
 */
export const sessionRoom = (familyId: string): string => `session:${familyId}`;

/**
 * Powód rozłączenia gniazda przez serwer (ADR 0080), wysyłany w `session.ended` tuż przed rozłączeniem:
 * - `token_expired`: minął czas tokenu dostępu; klient odświeża token i łączy się ponownie;
 * - `permissions_changed`: zmiana ról operatora; po ponownym połączeniu pokoje subskrybuje się od nowa;
 * - `session_revoked`: wylogowanie, „Unieważnij sesje” albo ponowne użycie tokenu odświeżającego;
 * - `account_inactive`: dezaktywacja operatora;
 * - `account_blocked`: blokada klienta;
 * - `session_extended`: operator przedłużył sesję hasłem i kodem TOTP (ADR 0080, ICK U16); stara rodzina sesji jest
 *   zamknięta, a nowy token odświeżający jest już w ciasteczku, więc klient odświeża token i łączy się ponownie.
 *
 * Po `session_revoked`, `account_inactive` i `account_blocked` odświeżenie tokenu się nie uda, więc klient kończy sesję.
 */
export const SESSION_END_REASONS = [
  'token_expired',
  'permissions_changed',
  'session_revoked',
  'account_inactive',
  'account_blocked',
  'session_extended',
] as const;
export type SessionEndReason = (typeof SESSION_END_REASONS)[number];

export interface SessionEnded {
  reason: SessionEndReason;
}

/** Hulajnoga na mapie floty: punkt początkowy z `GET /admin/fleet/map` i aktualizacje na żywo. */
export interface FleetMapScooter {
  id: string;
  number: number;
  lat: number | null;
  lon: number | null;
  batteryPct: number | null;
  fleetStatus: FleetStatus;
  online: boolean;
  lastSeenAt: string | null;
  speedKmh: number | null;
  locked: boolean | null;
}

export interface ServerToClientEvents {
  /** Zmiany pozycji, baterii i statusu zebrane w krótkim oknie (jedno zdarzenie zamiast setek). */
  'fleet.updates': (updates: FleetMapScooter[]) => void;
  /** Wysłanie komendy i każda zmiana jej statusu (potwierdzenie, odrzucenie, przekroczenie czasu). */
  'fleet.command': (command: CommandView) => void;
  /** Panel: każda zmiana przejazdu (stan, komenda w toku, problem). */
  'rentals.changed': (rental: RentalListItem) => void;
  /** Wszyscy połączeni: strefy się zmieniły (panel, aplikacja); szczegóły pobiera się przez REST. */
  'zones.changed': (event: ZonesChanged) => void;
  /** Klient: pełny widok jego przejazdu po każdej zmianie (stan, komenda, komunikat, liczniki). */
  'rental.updated': (rental: RentalView) => void;
  /** Klient: saldo i zaległości po każdym ruchu w portfelu i zmianie płatności (ADR 0050, D8). */
  'wallet.updated': (wallet: WalletSummary) => void;
  /**
   * Panel (pokój `tickets`) i klient (pokój `user:{id}`, tylko jego zgłoszenia): zmiana statusu, przypisania
   * albo odpowiedzi. Treść bez nazwisk i notatek; szczegóły pobiera się przez REST.
   */
  'ticket.updated': (ticket: TicketUpdated) => void;
  /** Klient: powiadomienie po wysyłce; wersja web pokazuje baner, aplikacja natywna pomija (ADR 0058). */
  'notification.created': (notification: NotificationView) => void;
  /**
   * Panel (pokój `payments`): nowa płatność albo zmiana jej statusu po zatwierdzeniu transakcji. Treść bez danych
   * klienta i kwot; lista i szczegóły pobierają wiersz przez REST z maskowaniem według uprawnień.
   */
  'payment.updated': (payment: PaymentUpdated) => void;
  /** Panel (pokój `service`): utworzenie zadania i każda zmiana statusu, przypisania albo części. */
  'service-task.updated': (task: ServiceTaskUpdated) => void;
  /** Panel (pokój `simulator`): stan z `simulator/status` przekazany przez API. */
  'simulator.status': (status: SimulatorStatusView) => void;
  /** Panel (pokój `simulator`): wynik polecenia z `simulator/control/result`. */
  'simulator.result': (result: SimulatorResult) => void;
  /**
   * Wszyscy połączeni: treści się zmieniły (ADR 0062); aplikacja pobiera `GET /content/mobile` z `If-None-Match`,
   * gdy rewizja jest wyższa niż w pamięci. Strona dostaje odświeżenie wywołaniem HTTP, nie przez Socket.IO.
   */
  'content.updated': (event: ContentUpdated) => void;
  /** Operator (pokój `staff:{id}`) i klient (pokój `user:{id}`): wydruk w stanie końcowym (ADR 0066). */
  'document.ready': (document: DocumentReady) => void;
  /** Klient (pokój `user:{id}`): eksport danych gotowy albo nieudany (ADR 0069). */
  'data-export.ready': (event: DataExportReady) => void;
  /**
   * Operator (pokój `staff:{id}` zlecającego): uruchomienie raportu w stanie końcowym (ADR 0071) z adresem pliku
   * z podpisem na 10 min; panel odpytuje `GET /admin/report-runs/{id}` jako zapas.
   */
  'report.ready': (run: ReportReady) => void;
  /** Gniazdo operatora albo klienta tuż przed rozłączeniem przez serwer (ADR 0080). */
  'session.ended': (event: SessionEnded) => void;
}

/** `report.ready`: widok uruchomienia jak w `GET /admin/report-runs/{id}` (stan `SUCCEEDED` albo `FAILED`). */
export type ReportReady = ReportRunView;

export interface ContentUpdated {
  /**
   * `fn_content_revision()` po zmianie; wspólny licznik strony i aplikacji. Klient po zdarzeniu zawsze pobiera treść
   * od nowa (żądanie warunkowe), bez porównywania rewizji: o świeżości decyduje skrót treści (`PublicContent.hash`).
   */
  revision: number;
  clients: ContentClient[];
  at: string;
}

export interface DocumentReady {
  id: string;
  documentType: DocumentType;
  status: Extract<JobStatus, 'SUCCEEDED' | 'FAILED'>;
  format: DocumentFormat;
  errorCode?: string;
  /** Adresy z podpisem na 10 min; przy błędzie PDF zostaje DOCX. */
  files: { docx?: DocumentFileLink; pdf?: DocumentFileLink };
}

export interface DataExportReady {
  id: string;
  status: Extract<JobStatus, 'SUCCEEDED' | 'FAILED'>;
  state: Extract<DataExportState, 'SUCCEEDED' | 'FAILED'>;
  sizeBytes: number | null;
  expiresAt: string | null;
}

export interface TicketUpdated {
  id: string;
  number: number;
  scooterId: string;
  source: TicketSource;
  autoKind: AutoTicketKind | null;
  status: TicketStatus;
  urgent: boolean;
  /** Tylko w pokoju `tickets` (panel); klient nie dostaje danych o operatorach (ADR 0055). */
  assigneeId?: string | null;
  /** Nowa odpowiedź dla klienta, jeszcze nieprzeczytana. */
  hasUnreadReply: boolean;
  updatedAt: string;
}

export interface PaymentUpdated {
  id: string;
  purpose: PaymentPurpose;
  status: PaymentStatus;
  rentalId: string | null;
  /** Klient płatności: karta portfela klienta w panelu odświeża się tylko przy jego płatności. */
  userId: string;
  updatedAt: string;
}

export interface ServiceTaskUpdated {
  id: string;
  number: number;
  scooterId: string;
  ticketId: string | null;
  type: ServiceTaskType;
  status: ServiceTaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  updatedAt: string;
}

export interface ZonesChanged {
  zoneIds: string[];
  at: string;
}

/** Odpowiedź na dołączenie do pokoju (potwierdzenie Socket.IO). */
export type SubscribeAck = { ok: true } | { ok: false; code: 'UNAUTHENTICATED' | 'FORBIDDEN' };

/**
 * Połączenie wymaga tokenu dostępowego operatora albo klienta w `auth.token` (ADR 0035); bez niego
 * serwer rozłącza klienta. Klient trafia do pokoju `user:{id}` od razu po połączeniu.
 */
export interface ClientToServerEvents {
  /** Dołączenie do pokoju `fleet`; wymaga uprawnienia `scooters.read`. */
  'fleet.subscribe': (ack: (result: SubscribeAck) => void) => void;
  /** Dołączenie do pokoju `rentals`; wymaga uprawnienia `rentals.read`. */
  'rentals.subscribe': (ack: (result: SubscribeAck) => void) => void;
  /** Dołączenie do pokoju `tickets`; wymaga uprawnienia `tickets.read`. */
  'tickets.subscribe': (ack: (result: SubscribeAck) => void) => void;
  /** Dołączenie do pokoju `service`; wymaga uprawnienia `service.read`. */
  'service.subscribe': (ack: (result: SubscribeAck) => void) => void;
  /** Dołączenie do pokoju `payments`; wymaga uprawnienia `payments.read`. */
  'payments.subscribe': (ack: (result: SubscribeAck) => void) => void;
  /** Dołączenie do pokoju `simulator`; wymaga uprawnienia `simulator.manage`. */
  'simulator.subscribe': (ack: (result: SubscribeAck) => void) => void;
}
