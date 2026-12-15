'use client';

/**
 * Połączenie Socket.IO panelu (ADR 0012, ADR 0036, ADR 0055, ADR 0059): jedno połączenie na kartę, wspólne dla
 * nawigacji i ekranu. Ekran dołącza do pokojów według potrzeb (`rentals`, `fleet`, `tickets`, `service`,
 * `simulator`), a zmiany stref (`zones.changed`) przychodzą do wszystkich połączonych bez dołączania do pokoju.
 * Gotowe wydruki (`document.ready`, ADR 0066) i raporty (`report.ready`, ADR 0071) operatora przychodzą do jego
 * pokoju `staff:{id}`.
 * Zdarzenia tylko przyspieszają odświeżenie; po ponownym połączeniu ekran pobiera stan z REST.
 */
import type {
  ClientToServerEvents,
  DocumentReady,
  FleetMapScooter,
  PaymentUpdated,
  RentalListItem,
  ReportReady,
  ServerToClientEvents,
  ServiceTaskUpdated,
  SessionEndReason,
  SimulatorResult,
  SimulatorStatusView,
  TicketUpdated,
  ZonesChanged,
} from '@hulajnogi/shared';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL, endSession, getAccessToken, refreshSession } from './api';

interface StaffFeed {
  /** Zmiana przejazdu (pokój `rentals`, uprawnienie `rentals.read`). */
  rentals?: (rental: RentalListItem) => void;
  /** Pozycje i statusy floty (pokój `fleet`, uprawnienie `scooters.read`). */
  fleet?: (updates: FleetMapScooter[]) => void;
  /** Zmiana stref u innego operatora albo w tej karcie (ADR 0047). */
  zones?: (event: ZonesChanged) => void;
  /** Zmiana zgłoszenia (pokój `tickets`, uprawnienie `tickets.read`). */
  tickets?: (ticket: TicketUpdated) => void;
  /** Nowa płatność albo zmiana jej statusu (pokój `payments`, uprawnienie `payments.read`). */
  payments?: (payment: PaymentUpdated) => void;
  /** Zmiana zadania serwisowego (pokój `service`, uprawnienie `service.read`). */
  service?: (task: ServiceTaskUpdated) => void;
  /** Stan symulatora (pokój `simulator`, uprawnienie `simulator.manage`). */
  simulatorStatus?: (status: SimulatorStatusView) => void;
  /** Wynik polecenia symulatora (pokój `simulator`). */
  simulatorResult?: (result: SimulatorResult) => void;
  /**
   * Wydruk tego operatora w stanie końcowym (`document.ready`, ADR 0066): pokój `staff:{id}` gniazdo dostaje przy
   * połączeniu, więc nie ma osobnej subskrypcji.
   */
  documentReady?: (document: DocumentReady) => void;
  /** Raport tego operatora w stanie końcowym (`report.ready`, ADR 0071), też w pokoju `staff:{id}`. */
  reportReady?: (run: ReportReady) => void;
  /** Ponowne połączenie po przerwie: zdarzenia z przerwy przepadły, stan trzeba pobrać od nowa. */
  reconnected?: () => void;
}

type Room = 'rentals' | 'fleet' | 'tickets' | 'service' | 'payments' | 'simulator';
type Handlers = { current: StaffFeed };
type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SUBSCRIBE = {
  rentals: 'rentals.subscribe',
  fleet: 'fleet.subscribe',
  tickets: 'tickets.subscribe',
  service: 'service.subscribe',
  payments: 'payments.subscribe',
  simulator: 'simulator.subscribe',
} as const satisfies Record<Room, keyof ClientToServerEvents>;

/** Wspólne połączenie karty; zamykane chwilę po odejściu ostatniego odbiorcy (przejście między ekranami). */
let socket: AppSocket | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
const subscribers = new Set<Handlers>();
/** Wynik dołączenia do pokoju w bieżącym połączeniu; po rozłączeniu pokoje dołącza się od nowa. */
const joined = new Map<Room, Promise<boolean>>();
const stateListeners = new Set<() => void>();

const notify = () => stateListeners.forEach((listener) => listener());

function join(room: Room): Promise<boolean> {
  const s = socket;
  if (!s?.connected) return Promise.resolve(false);
  let pending = joined.get(room);
  if (!pending) {
    pending = new Promise<boolean>((resolve) => s.emit(SUBSCRIBE[room], (ack) => resolve(ack.ok)));
    joined.set(room, pending);
  }
  return pending;
}

/**
 * Rozłączenie przez serwer dla każdego gniazda panelu (ADR 0080). Serwer wysyła `session.ended` z powodem tuż przed
 * rozłączeniem. Po końcu sesji odświeżenie i tak się nie uda, więc panel wraca do logowania z komunikatem. Po
 * wygaśnięciu tokenu albo zmianie ról odświeża sesję (z nowymi uprawnieniami) i łączy się ponownie. `onDisconnect`
 * dostaje każde rozłączenie, także z powodu sieci.
 */
export function followServerDisconnects(s: AppSocket, onDisconnect?: () => void): void {
  let ended: SessionEndReason | null = null;
  s.on('session.ended', (event) => {
    ended = event.reason;
  });
  s.on('disconnect', (reason) => {
    onDisconnect?.();
    const why = ended;
    ended = null;
    if (reason !== 'io server disconnect') return;
    if (why === 'session_revoked' || why === 'account_inactive') {
      endSession();
      return;
    }
    void refreshSession().then((session) => session && s.connect());
  });
}

function connect(): AppSocket {
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  if (socket) return socket;
  // Token dostępowy przy każdym połączeniu (także ponownym); serwer rozłącza klienta bez tokenu (ADR 0035).
  const s: AppSocket = io(API_URL, { transports: ['websocket'], auth: (cb) => cb({ token: getAccessToken() }) });
  let connections = 0;
  const each = (fn: (feed: StaffFeed) => void) => subscribers.forEach((h) => fn(h.current));
  s.on('connect', () => {
    joined.clear();
    if (connections++ > 0) each((f) => f.reconnected?.());
    notify();
  });
  followServerDisconnects(s, () => {
    joined.clear();
    notify();
  });
  s.on('rentals.changed', (rental) => each((f) => f.rentals?.(rental)));
  s.on('fleet.updates', (updates) => each((f) => f.fleet?.(updates)));
  s.on('zones.changed', (event) => each((f) => f.zones?.(event)));
  s.on('ticket.updated', (ticket) => each((f) => f.tickets?.(ticket)));
  s.on('service-task.updated', (task) => each((f) => f.service?.(task)));
  s.on('payment.updated', (payment) => each((f) => f.payments?.(payment)));
  s.on('simulator.status', (status) => each((f) => f.simulatorStatus?.(status)));
  s.on('simulator.result', (result) => each((f) => f.simulatorResult?.(result)));
  s.on('document.ready', (document) => each((f) => f.documentReady?.(document)));
  s.on('report.ready', (run) => each((f) => f.reportReady?.(run)));
  socket = s;
  return s;
}

function release(handlers: Handlers): void {
  subscribers.delete(handlers);
  if (subscribers.size > 0 || closeTimer) return;
  closeTimer = setTimeout(() => {
    closeTimer = null;
    if (subscribers.size > 0) return;
    socket?.disconnect();
    socket = null;
    joined.clear();
  }, 2000);
}

/** Zwraca, czy panel jest połączony i dołączył do wszystkich pokojów potrzebnych temu odbiorcy. */
export function useStaffFeed(feed: StaffFeed): boolean {
  const handlers = useRef(feed);
  handlers.current = feed;
  const [live, setLive] = useState(false);
  const rooms: Room[] = [];
  if (feed.rentals) rooms.push('rentals');
  if (feed.fleet) rooms.push('fleet');
  if (feed.tickets) rooms.push('tickets');
  if (feed.service) rooms.push('service');
  if (feed.payments) rooms.push('payments');
  if (feed.simulatorStatus || feed.simulatorResult) rooms.push('simulator');
  const key = rooms.join(',');
  const wanted =
    key !== '' ||
    Boolean(feed.zones) ||
    Boolean(feed.documentReady) ||
    Boolean(feed.reportReady) ||
    Boolean(feed.reconnected);

  useEffect(() => {
    if (!wanted) return;
    const list = key ? (key.split(',') as Room[]) : [];
    const s = connect();
    subscribers.add(handlers);
    let current = true;
    const update = () => {
      if (!s.connected) {
        setLive(false);
        return;
      }
      void Promise.all(list.map(join)).then((results) => current && setLive(results.every(Boolean)));
    };
    stateListeners.add(update);
    update();
    return () => {
      current = false;
      stateListeners.delete(update);
      release(handlers);
    };
  }, [key, wanted]);

  return live;
}
