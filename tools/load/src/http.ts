/** Żądania do API i gniazdo Socket.IO z tokenem pomiarowym (ADR 0077). */
import type { ClientToServerEvents, ServerToClientEvents } from '@hulajnogi/shared';
import { io, type Socket } from 'socket.io-client';
import { apiUrl } from './env.js';

export interface ApiResponse<T> {
  status: number;
  body: T;
  ms: number;
}

export async function api<T = unknown>(
  path: string,
  {
    token,
    method = 'GET',
    json,
    headers = {},
  }: { token?: string; method?: string; json?: unknown; headers?: Record<string, string> } = {},
): Promise<ApiResponse<T>> {
  const started = performance.now();
  const res = await fetch(`${apiUrl()}${path}`, {
    method,
    headers: {
      ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : undefined,
  });
  const text = await res.text();
  const ms = performance.now() - started;
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body: body as T, ms };
}

export type ApiSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Gniazdo z tokenem w `auth` (klient dołącza do `user:{id}`, operator do `staff:{id}`). */
export function connectSocket(token: string): Promise<ApiSocket> {
  const socket: ApiSocket = io(apiUrl(), { auth: { token }, transports: ['websocket'], reconnection: false });
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
    socket.once('disconnect', (reason) => reject(new Error(`Gniazdo rozłączone: ${reason}`)));
  });
}
