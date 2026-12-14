import { useSyncExternalStore } from 'react';

/**
 * Stan połączenia z API (ICK U15, ADR 0087): bez nowej zależności, z dwóch źródeł. Nieudane żądanie (`NETWORK`)
 * albo zerwane gniazdo Socket.IO włącza pasek „Brak połączenia”, a każda odpowiedź API i ponowne połączenie gniazda
 * go wyłączają. `lastOkAt` to czas ostatnich świeżych danych („Dane z 12:04”).
 */
interface ConnectionState {
  offline: boolean;
  lastOkAt: number | null;
}

let state: ConnectionState = { offline: false, lastOkAt: null };
let requestFailed = false;
let socketDown = false;
const listeners = new Set<() => void>();
const retryListeners = new Set<() => void>();

function update(): void {
  const offline = requestFailed || socketDown;
  const lastOkAt = offline ? state.lastOkAt : Date.now();
  // Pasek pokazuje godzinę z minutą: w trybie online stan zmienia się najwyżej raz na minutę.
  const sameMinute = state.lastOkAt !== null && Math.floor(lastOkAt! / 60_000) === Math.floor(state.lastOkAt / 60_000);
  if (offline === state.offline && (offline || sameMinute)) return;
  const wasOffline = state.offline;
  state = { offline, lastOkAt };
  for (const listener of listeners) listener();
  // Po powrocie połączenia ekrany pobierają dane od nowa.
  if (wasOffline && !offline) for (const listener of retryListeners) listener();
}

/** Odpowiedź API (także błąd HTTP): serwer jest osiągalny. */
export function reportResponse(): void {
  requestFailed = false;
  update();
}

/** Żądanie bez odpowiedzi (`ApiError` z kodem `NETWORK`). */
export function reportNetworkError(): void {
  requestFailed = true;
  update();
}

/** Gniazdo Socket.IO połączone albo zerwane przez sieć (nie przez serwer przy wygaśnięciu tokenu). */
export function reportSocket(connected: boolean): void {
  socketDown = !connected;
  if (connected) requestFailed = false;
  update();
}

/** Bieżący stan (poza komponentami i w testach). */
export function getConnection(): ConnectionState {
  return state;
}

export function useConnection(): ConnectionState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getConnection,
    getConnection,
  );
}

/** Ponowna próba: ekrany i stan przejazdu pobierają dane od nowa (przycisk „Ponów” i powrót połączenia). */
export function retryConnection(): void {
  for (const listener of retryListeners) listener();
}

export function onConnectionRetry(listener: () => void): () => void {
  retryListeners.add(listener);
  return () => retryListeners.delete(listener);
}
