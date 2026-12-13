/**
 * Klient API panelu. Panel zna tylko API (ADR 0004); błędy mają format `{ code, message, details }`
 * (arc42 §8.8), a tekst dla operatora pochodzi z pliku tłumaczeń pod kluczem `error.<code>`.
 *
 * Sesja (ADR 0035): token dostępowy jest tylko w pamięci tej karty, token odświeżający w ciasteczku
 * httpOnly API (ścieżka `/admin/auth`). Odpowiedź 401 wywołuje jedno wspólne odświeżenie i ponowienie.
 */
import type { StaffSession } from '@hulajnogi/shared';
import { t } from './i18n';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const AUTH_PATH = '/admin/auth';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(code);
  }
}

let accessToken: string | null = null;
let refreshing: Promise<StaffSession | null> | null = null;
const listeners = new Set<(session: StaffSession | null, ended: boolean) => void>();

export function getAccessToken(): string | null {
  return accessToken;
}

/**
 * Sesja z logowania albo odświeżenia; powiadamia dostawcę sesji (nawigacja, uprawnienia). `ended`: sesję zakończył
 * serwer (wylogowanie na innym urządzeniu, unieważnienie, dezaktywacja, ADR 0080), więc logowanie pokaże komunikat.
 */
export function applySession(session: StaffSession | null, ended = false): void {
  accessToken = session?.accessToken ?? null;
  for (const listener of listeners) listener(session, ended);
}

/** Koniec sesji z `401 SESSION_REVOKED` albo `session.ended` z Socket.IO; odświeżenie i tak by się nie udało. */
export function endSession(): void {
  if (accessToken) applySession(null, true);
}

/**
 * Po błędzie żądania: `true`, gdy token odświeżono i żądanie można ponowić. `SESSION_REVOKED` kończy sesję bez próby
 * odświeżenia; `refresh = false` (punkty `/admin/auth`) nie odświeża po `UNAUTHENTICATED`.
 */
async function recovered(error: unknown, refresh = true): Promise<boolean> {
  if (!(error instanceof ApiRequestError)) return false;
  if (error.code === 'SESSION_REVOKED') {
    endSession();
    return false;
  }
  return refresh && error.code === 'UNAUTHENTICATED' && (await refreshSession()) !== null;
}

export function onSessionChange(listener: (session: StaffSession | null, ended: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Nowy token z ciasteczka; równoległe wywołania czekają na jedno żądanie (rotacja tokenu). */
export function refreshSession(): Promise<StaffSession | null> {
  refreshing ??= request<StaffSession>(`${AUTH_PATH}/refresh`, { method: 'POST' })
    .then((session) => {
      applySession(session);
      return session;
    })
    .catch(() => {
      applySession(null);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  try {
    return await request<T>(path, init);
  } catch (error) {
    // Wygasły token dostępowy: jedno odświeżenie i ponowienie; brak sesji kończy się powrotem do logowania.
    if (!(await recovered(error, !path.startsWith(AUTH_PATH)))) throw error;
    return request<T>(path, init);
  }
}

/**
 * Plik z punktu wymagającego tokenu (podgląd PDF szablonu, „Lista pól (DOCX)”): odpowiedź jako `Blob`, bo adres
 * bez nagłówka `authorization` nie zadziała w `<iframe>` ani w odnośniku. Błąd ma format jak w `api()`.
 */
export async function apiBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const once = async () => {
    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, {
        ...init,
        credentials: 'omit',
        headers: { ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}), ...init.headers },
      });
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error;
      throw new ApiRequestError(0, 'NETWORK');
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiRequestError(res.status, body?.code ?? 'INTERNAL_ERROR', body?.details);
    }
    return res.blob();
  };
  try {
    return await once();
  } catch (error) {
    if (!(await recovered(error))) throw error;
    return once();
  }
}

/** Nazwa pliku z nagłówka `content-disposition` (`filename*=UTF-8''…` ma pierwszeństwo przed `filename="…"`). */
export function dispositionFileName(header: string | null): string | null {
  if (!header) return null;
  const encoded = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      // Niepoprawne kodowanie: zostaje zwykła nazwa.
    }
  }
  const plain = /filename\s*=\s*"([^"]*)"|filename\s*=\s*([^;]+)/.exec(header);
  return (plain?.[1] ?? plain?.[2])?.trim() || null;
}

/**
 * Plik z treścią żądania (eksport list, ADR 0073: `POST /admin/{zasób}/export`): odpowiedź jako `Blob` z nazwą
 * z `content-disposition` (API wystawia ten nagłówek w CORS). Błąd ma format jak w `api()`, także po odświeżeniu sesji.
 */
export async function apiDownload(
  path: string,
  init: { json?: unknown; signal?: AbortSignal } = {},
): Promise<{ blob: Blob; fileName: string | null }> {
  const once = async () => {
    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, {
        method: 'POST',
        credentials: 'omit',
        signal: init.signal,
        headers: {
          'content-type': 'application/json',
          ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(init.json ?? {}),
      });
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error;
      throw new ApiRequestError(0, 'NETWORK');
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiRequestError(res.status, body?.code ?? 'INTERNAL_ERROR', body?.details);
    }
    return { blob: await res.blob(), fileName: dispositionFileName(res.headers.get('content-disposition')) };
  };
  try {
    return await once();
  } catch (error) {
    if (!(await recovered(error))) throw error;
    return once();
  }
}

/** Pełny adres pliku z adresu względnego API (`/files/{id}?exp&sig`, ADR 0057). */
export const fileUrl = (url: string) => (/^https?:\/\//.test(url) ? url : `${API_URL}${url}`);

async function request<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      // Ciasteczko sesji wysyłamy tylko do punktów logowania; reszta API dostaje token w nagłówku.
      credentials: path.startsWith(AUTH_PATH) ? 'include' : 'omit',
      headers: {
        ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
        ...rest.headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiRequestError(0, 'NETWORK');
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiRequestError(res.status, body?.code ?? 'INTERNAL_ERROR', body?.details);
  return body as T;
}

/**
 * Komunikat dla operatora: tłumaczenie kodu błędu (ze szczegółami, np. liczbą prób) albo kod
 * w ogólnym komunikacie.
 */
export function errorMessage(error: unknown): string {
  const code = error instanceof ApiRequestError ? error.code : 'INTERNAL_ERROR';
  const details = error instanceof ApiRequestError && isRecord(error.details) ? error.details : {};
  const values: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(details)) {
    if (typeof value === 'string' || typeof value === 'number') values[key] = value;
  }
  if (typeof values.retryAfterSeconds === 'number') values.retryAfterMinutes = Math.ceil(values.retryAfterSeconds / 60);
  return t.has(`error.${code}`) ? t.dynamic(`error.${code}`, values) : t('error.unknown', { code });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
