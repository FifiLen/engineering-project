import {
  FLEET_ROOM,
  PAYMENTS_ROOM,
  RENTALS_CUSTOMER_DATA_ROOM,
  RENTALS_ROOM,
  SERVICE_ROOM,
  SIMULATOR_ROOM,
  sessionRoom,
  staffRoom,
  TICKETS_ROOM,
  userRoom,
  type ClientToServerEvents,
  type CommandView,
  type ContentUpdated,
  type DataExportReady,
  type DocumentReady,
  type FleetMapScooter,
  type NotificationView,
  type PaymentUpdated,
  personalFields,
  rentalsResource,
  type RentalListItem,
  type RentalView,
  type ReportReady,
  type ServerToClientEvents,
  type ServiceTaskUpdated,
  type SessionEndReason,
  type SimulatorResult,
  type SimulatorStatusView,
  type SubscribeAck,
  type TicketUpdated,
  type WalletSummary,
} from '@hulajnogi/shared';
import type { Permission } from '@hulajnogi/core';
import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  type OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { type Database, DrizzleCustomerSessionRepository } from '@hulajnogi/db';
import { JWT } from '../auth/auth.tokens.js';
import type { JwtCodec, TokenClaims, TokenType } from '../auth/crypto/jwt.js';
import { type SessionEnd, SessionRevocations } from '../auth/session-revocations.service.js';
import { StaffPermissionsService } from '../auth/staff-permissions.service.js';
import { CONFIG, type AppConfig } from '../config.js';
import { withoutCustomerData } from '../common/list-masking.js';
import { DB } from '../database/database.module.js';

interface SocketData {
  staffId?: string;
  userId?: string;
  /** `sid` z tokenu operatora: subskrypcja pokoju sprawdza sesję jak REST (ADR 0080). */
  sessionId?: string;
}

const RENTAL_PERSONAL_FIELDS = personalFields(rentalsResource) as (keyof RentalListItem & string)[];

function tryVerify(jwt: JwtCodec, token: string, type: TokenType, now: Date): TokenClaims | null {
  try {
    return jwt.verify(token, type, now);
  } catch {
    return null;
  }
}

type ClientSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

/**
 * Zdarzenia na żywo (ADR 0012, arc42 §8.7). Panel łączy się z tokenem operatora i dołącza do pokoi `fleet`
 * (`scooters.read`), `rentals` (`rentals.read`), `tickets` (`tickets.read`), `service` (`service.read`)
 * i `simulator` (`simulator.manage`, tylko przy włączonym sterowaniu symulatorem, ADR 0059); aplikacja łączy się
 * z tokenem klienta i od razu trafia do pokoju `user:{id}` ze zmianami swoich przejazdów, zgłoszeń, powiadomień,
 * wydruków i eksportu danych (ADR 0035, ADR 0036, ADR 0055, ADR 0058, ADR 0066, ADR 0069). Operator trafia przy
 * połączeniu do pokoju `staff:{id}` ze swoimi wydrukami i raportami (ADR 0071).
 *
 * Sesja (ADR 0080): połączenie wymaga aktywnej sesji z tokenu (operator także aktywnego konta), gniazdo dołącza do
 * pokoju rodziny sesji `session:{id}`, a serwer rozłącza je z `session.ended` po upływie `exp` tokenu, po końcu
 * sesji, dezaktywacji, blokadzie klienta i zmianie ról. Panel i aplikacja po rozłączeniu odświeżają token i łączą się
 * ponownie.
 */
// CORS i pochodzenie ustawia `OriginCheckedIoAdapter` w bootstrap.ts z listy `CORS_ORIGINS` (ADR 0079).
@WebSocketGateway()
export class FleetGateway implements OnGatewayConnection {
  @WebSocketServer()
  private readonly server?: Server<ClientToServerEvents, ServerToClientEvents>;
  /**
   * Uwierzytelnienie gniazda w toku: sprawdzenie sesji przy połączeniu czyta bazę, a klient może wysłać subskrypcję
   * zaraz po `connect`, więc subskrypcja czeka na wynik.
   */
  private readonly authenticated = new WeakMap<ClientSocket, Promise<TokenClaims | null>>();

  constructor(
    @Inject(JWT) private readonly jwt: JwtCodec,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(DB) private readonly db: Database,
    private readonly permissions: StaffPermissionsService,
    revocations: SessionRevocations,
  ) {
    revocations.listen((event) => this.sessionEnded(event));
  }

  async handleConnection(socket: ClientSocket): Promise<void> {
    const token = (socket.handshake.auth as { token?: unknown }).token;
    const now = new Date();
    const pending = typeof token === 'string' ? this.authenticate(socket, token, now) : Promise.resolve(null);
    this.authenticated.set(socket, pending);
    const claims = await pending;
    if (!claims) {
      // Panel i aplikacja po rozłączeniu odświeżają token i łączą się ponownie.
      socket.disconnect(true);
      return;
    }
    // Gniazdo nie żyje dłużej niż token: odebrana rola albo sesja unieważniona w innej instancji przestaje działać
    // najpóźniej po 15 min.
    const timer = setTimeout(() => this.end(socket, 'token_expired'), Math.max(0, claims.exp * 1000 - Date.now()));
    timer.unref();
    socket.once('disconnect', () => clearTimeout(timer));
  }

  /** Token operatora albo klienta z aktywną sesją; dołącza gniazdo do pokoju właściciela i rodziny sesji. */
  private async authenticate(socket: ClientSocket, token: string, now: Date): Promise<TokenClaims | null> {
    const staff = tryVerify(this.jwt, token, 'staff', now);
    if (staff) {
      const [session, state] = await Promise.all([
        this.permissions.session(staff.sub, staff.sid, now.getTime()),
        this.permissions.get(staff.sub, now.getTime()),
      ]);
      if (!session.active || !session.familyId || !state.active) return null;
      socket.data.staffId = staff.sub;
      socket.data.sessionId = staff.sid;
      // Własny pokój operatora: gotowe wydruki (`document.ready`, ADR 0066) bez osobnej subskrypcji.
      await socket.join([staffRoom(staff.sub), sessionRoom(session.familyId)]);
      return staff;
    }
    const customer = tryVerify(this.jwt, token, 'customer', now);
    if (!customer?.sid) return null;
    // Klient: sesja tylko przy połączeniu (REST bez zmian, pytanie 5 planu iteracji 9); blokada unieważnia sesje.
    const session = await new DrizzleCustomerSessionRepository(this.db).familyState(customer.sid, customer.sub, now);
    if (!session?.active) return null;
    socket.data.userId = customer.sub;
    await socket.join([userRoom(customer.sub), sessionRoom(session.familyId)]);
    return customer;
  }

  /** Powód przed rozłączeniem; klient po `token_expired` łączy się ponownie, po końcu sesji wraca do logowania. */
  private end(socket: ClientSocket, reason: SessionEndReason): void {
    socket.emit('session.ended', { reason });
    socket.disconnect(true);
  }

  /** Koniec sesji z `SessionRevocations` (po zatwierdzeniu transakcji): rozłącza gniazda właściciela albo sesji. */
  private sessionEnded(event: SessionEnd): void {
    if (!this.server) return;
    const room =
      event.kind === 'staff'
        ? staffRoom(event.staffId)
        : event.kind === 'customer'
          ? userRoom(event.userId)
          : sessionRoom(event.familyId);
    this.server.to(room).emit('session.ended', { reason: event.reason });
    this.server.in(room).disconnectSockets(true);
  }

  @SubscribeMessage('fleet.subscribe')
  subscribe(@ConnectedSocket() socket: ClientSocket): Promise<SubscribeAck> {
    return this.joinStaffRoom(socket, FLEET_ROOM, 'scooters.read');
  }

  @SubscribeMessage('rentals.subscribe')
  async subscribeRentals(@ConnectedSocket() socket: ClientSocket): Promise<SubscribeAck> {
    const ack = await this.joinStaffRoom(socket, RENTALS_ROOM, 'rentals.read');
    // Dane klienta w zdarzeniu tylko z `users.read`, jak w REST (S11); zmiana ról rozłącza gniazdo (ADR 0080).
    if (ack.ok && (await this.permissions.get(socket.data.staffId!)).permissions.has('users.read')) {
      await socket.join(RENTALS_CUSTOMER_DATA_ROOM);
    }
    return ack;
  }

  @SubscribeMessage('tickets.subscribe')
  subscribeTickets(@ConnectedSocket() socket: ClientSocket): Promise<SubscribeAck> {
    return this.joinStaffRoom(socket, TICKETS_ROOM, 'tickets.read');
  }

  @SubscribeMessage('service.subscribe')
  subscribeService(@ConnectedSocket() socket: ClientSocket): Promise<SubscribeAck> {
    return this.joinStaffRoom(socket, SERVICE_ROOM, 'service.read');
  }

  @SubscribeMessage('payments.subscribe')
  subscribePayments(@ConnectedSocket() socket: ClientSocket): Promise<SubscribeAck> {
    return this.joinStaffRoom(socket, PAYMENTS_ROOM, 'payments.read');
  }

  /** Symulator wyłączony w konfiguracji (ADR 0059) wygląda jak brak uprawnienia. */
  @SubscribeMessage('simulator.subscribe')
  subscribeSimulator(@ConnectedSocket() socket: ClientSocket): Promise<SubscribeAck> {
    if (!this.config.SIMULATOR_CONTROL_ENABLED) return Promise.resolve({ ok: false, code: 'FORBIDDEN' });
    return this.joinStaffRoom(socket, SIMULATOR_ROOM, 'simulator.manage');
  }

  private async joinStaffRoom(socket: ClientSocket, room: string, permission: Permission): Promise<SubscribeAck> {
    await this.authenticated.get(socket);
    const staffId = socket.data.staffId;
    if (!staffId || socket.disconnected) return { ok: false, code: 'UNAUTHENTICATED' };
    const [session, state] = await Promise.all([
      this.permissions.session(staffId, socket.data.sessionId),
      this.permissions.get(staffId),
    ]);
    if (!session.active || !state.active) return { ok: false, code: 'UNAUTHENTICATED' };
    if (!state.permissions.has(permission)) return { ok: false, code: 'FORBIDDEN' };
    await socket.join(room);
    return { ok: true };
  }

  updates(updates: FleetMapScooter[]): void {
    if (updates.length) this.server?.to(FLEET_ROOM).emit('fleet.updates', updates);
  }

  command(command: CommandView): void {
    this.server?.to(FLEET_ROOM).emit('fleet.command', command);
  }

  /** Pełny wiersz do operatorów z `users.read`, reszcie pokoju `rentals` bez danych klienta (S11). */
  rentalChanged(rental: RentalListItem): void {
    this.server?.to(RENTALS_CUSTOMER_DATA_ROOM).emit('rentals.changed', rental);
    this.server
      ?.to(RENTALS_ROOM)
      .except(RENTALS_CUSTOMER_DATA_ROOM)
      .emit('rentals.changed', withoutCustomerData(rental, RENTAL_PERSONAL_FIELDS));
  }

  /** Zmiana stref dla wszystkich połączonych (panel, aplikacja); dane pobiera się przez REST. */
  zonesChanged(zoneIds: string[]): void {
    this.server?.emit('zones.changed', { zoneIds, at: new Date().toISOString() });
  }

  /**
   * Zmiana treści dla wszystkich połączonych (ADR 0062), po zatwierdzeniu transakcji jak `zones.changed`; aplikacja
   * pobiera `GET /content/mobile` z `If-None-Match`. Strona dostaje odświeżenie wywołaniem HTTP (`site.revalidate`).
   */
  contentUpdated(event: ContentUpdated): void {
    this.server?.emit('content.updated', event);
  }

  rentalUpdated(userId: string, rental: RentalView): void {
    this.server?.to(userRoom(userId)).emit('rental.updated', rental);
  }

  walletUpdated(userId: string, wallet: WalletSummary): void {
    this.server?.to(userRoom(userId)).emit('wallet.updated', wallet);
  }

  /**
   * Zgłoszenie: panel (pokój `tickets`) i zgłaszający klient (ADR 0055); treść bez nazwisk i notatek, a klient
   * dostaje wersję bez przypisanego operatora.
   */
  ticketUpdated(ticket: TicketUpdated, reporterId: string | null): void {
    this.server?.to(TICKETS_ROOM).emit('ticket.updated', ticket);
    if (!reporterId) return;
    const forCustomer: TicketUpdated = { ...ticket };
    delete forCustomer.assigneeId;
    this.server?.to(userRoom(reporterId)).emit('ticket.updated', forCustomer);
  }

  serviceTaskUpdated(task: ServiceTaskUpdated): void {
    this.server?.to(SERVICE_ROOM).emit('service-task.updated', task);
  }

  /** Bez danych klienta i kwot, więc jedna treść dla całego pokoju `payments` (inaczej niż `rentals.changed`). */
  paymentUpdated(payment: PaymentUpdated): void {
    this.server?.to(PAYMENTS_ROOM).emit('payment.updated', payment);
  }

  /** Powiadomienie klienta po wysyłce (ADR 0058): baner w wersji web, aplikacja natywna je pomija. */
  notificationCreated(userId: string, notification: NotificationView): void {
    this.server?.to(userRoom(userId)).emit('notification.created', notification);
  }

  /** Wydruk w stanie końcowym (ADR 0066): do zlecającego operatora (`staff:{id}`) albo klienta (`user:{id}`). */
  documentReady(requester: { staffId: string | null; userId: string | null }, document: DocumentReady): void {
    if (requester.staffId) this.server?.to(staffRoom(requester.staffId)).emit('document.ready', document);
    if (requester.userId) this.server?.to(userRoom(requester.userId)).emit('document.ready', document);
  }

  /** Raport gotowy albo nieudany (ADR 0071), do pokoju zlecającego operatora. */
  reportReady(staffId: string, run: ReportReady): void {
    this.server?.to(staffRoom(staffId)).emit('report.ready', run);
  }

  /** Eksport danych gotowy albo nieudany (ADR 0069), do pokoju klienta. */
  dataExportReady(userId: string, event: DataExportReady): void {
    this.server?.to(userRoom(userId)).emit('data-export.ready', event);
  }

  simulatorStatus(status: SimulatorStatusView): void {
    this.server?.to(SIMULATOR_ROOM).emit('simulator.status', status);
  }

  simulatorResult(result: SimulatorResult): void {
    this.server?.to(SIMULATOR_ROOM).emit('simulator.result', result);
  }
}
