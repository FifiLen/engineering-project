/**
 * Klient API panelu. Panel zna tylko API (ADR 0004); błędy mają format `{ code, message, details }`
 * (arc42 §8.8), a tekst dla operatora pochodzi z pliku tłumaczeń pod kluczem `error.<code>`.
 *
 * Sesja (ADR 0035): token dostępowy jest tylko w pamięci tej karty, token odświeżający w ciasteczku
 * httpOnly API (ścieżka `/admin/auth`). Odpowiedź 401 wywołuje jedno wspólne odświeżenie i ponowienie.
 *
 * Koniec sesji (ADR 0080, ICK U16): po czasie `sessionExpiresAt` panel nie wraca do logowania, tylko czeka na
 * przedłużenie w oknie (`reauthenticate`). Żądania z 401 czekają na nie i ponawiają się z nowym tokenem, więc ekran
 * i wpisane dane zostają. Karty panelu uzgadniają przedłużenie przez `BroadcastChannel`.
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
let current: StaffSession | null = null;
let refreshing: Promise<StaffSession | null> | null = null;
const listeners = new Set<(session: StaffSession | null, ended: boolean) => void>();

/** Sesja wygasła, a żądania czekają na przedłużenie w oknie (`null` po „Zaloguj na innym koncie”). */
let expiry: { promise: Promise<StaffSession | null>; resolve: (session: StaffSession | null) => void } | null = null;
const expiryListeners = new Set<(expired: boolean) => void>();
/** Zapas na różnicę zegarów: chwilę przed końcem odświeżenie i tak by się nie udało. */
const EXPIRY_MARGIN_MS = 5_000;
const CHANNEL = 'hulajnogi.panel-session';
let channel: BroadcastChannel | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

/** Bieżąca sesja z logowania albo odświeżenia (koniec sesji, „Zapamiętaj to urządzenie”, operator). */
export function getSession(): StaffSession | null {
  return current;
}

/** Czy minął koniec sesji (token odświeżający): wtedy panel czeka na przedłużenie zamiast przekierować. */
export function sessionOver(now = Date.now()): boolean {
  return current !== null && now >= Date.parse(current.sessionExpiresAt) - EXPIRY_MARGIN_MS;
}

export function isSessionExpired(): boolean {
  return expiry !== null;
}

export function onSessionExpired(listener: (expired: boolean) => void): () => void {
  expiryListeners.add(listener);
  return () => expiryListeners.delete(listener);
}

/**
 * Wspólne oczekiwanie wszystkich żądań na przedłużenie sesji w oknie (ICK U16). Woła je też odliczanie w panelu, gdy
 * czas sesji minie, zanim jakieś żądanie dostanie 401.
 */
export function waitForReauth(): Promise<StaffSession | null> {
  if (!expiry) {
    let resolve!: (session: StaffSession | null) => void;
    const promise = new Promise<StaffSession | null>((r) => (resolve = r));
    expiry = { promise, resolve };
    for (const listener of expiryListeners) listener(true);
  }
  return expiry.promise;
}

function settleExpiry(session: StaffSession | null): void {
  const pending = expiry;
  expiry = null;
  pending?.resolve(session);
  for (const listener of expiryListeners) listener(false);
}

/**
 * Kanał między kartami: przedłużenie w jednej karcie odświeża sesję w pozostałych (to samo ciasteczko), więc ich
 * pasek ostrzeżenia znika, a czekające żądania idą dalej.
 */
function sessionChannel(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
    if (event.data?.type === 'extended' && current) void refreshSession();
  };
  return channel;
}

/**
 * Sesja z logowania albo odświeżenia; powiadamia dostawcę sesji (nawigacja, uprawnienia). `ended`: sesję zakończył
 * serwer (wylogowanie na innym urządzeniu, unieważnienie, dezaktywacja, ADR 0080), więc logowanie pokaże komunikat.
 */
export function applySession(session: StaffSession | null, ended = false): void {
  accessToken = session?.accessToken ?? null;
  current = session;
  if (session) sessionChannel();
  if (expiry) settleExpiry(session);
  for (const listener of listeners) listener(session, ended);
}

/**
 * Przedłużenie sesji hasłem i kodem TOTP bez opuszczania strony (`POST /admin/auth/reauth`, ADR 0080). Konto
 * i „Zapamiętaj to urządzenie” z bieżącej sesji; czekające żądania ponawiają się z nowym tokenem.
 */
export async function reauthenticate(password: string, code: string): Promise<StaffSession> {
  if (!current) throw new ApiRequestError(401, 'UNAUTHENTICATED');
  const session = await request<StaffSession>(`${AUTH_PATH}/reauth`, {
    method: 'POST',
    json: { email: current.staff.email, password, code, remember: current.remembered },
  });
  applySession(session);
  sessionChannel()?.postMessage({ type: 'extended' });
  return session;
}

/** „Zaloguj na innym koncie” po wygaśnięciu: czekające żądania kończą się błędem, panel wraca do logowania. */
export function abandonSession(): void {
  applySession(null);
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
    // Po końcu sesji żądanie czeka na przedłużenie w oknie. Inna karta mogła już przedłużyć sesję (nowa rodzina
    // w ciasteczku): wtedy odświeżenie się uda. Unieważniona sesja kończy się powrotem do logowania z komunikatem.
    if (sessionOver()) return (await waitForReauth()) !== null;
    return (await refreshSession(true)) !== null;
  }
  return refresh && error.code === 'UNAUTHENTICATED' && (await refreshSession()) !== null;
}

export function onSessionChange(listener: (session: StaffSession | null, ended: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Nowy token z ciasteczka; równoległe wywołania czekają na jedno żądanie (rotacja tokenu). Po końcu sesji czeka na
 * przedłużenie w oknie; `ended`: nieudane odświeżenie to sesja zakończona przez serwer (komunikat przy logowaniu).
 */
export function refreshSession(ended = false): Promise<StaffSession | null> {
  if (expiry) return expiry.promise;
  refreshing ??= request<StaffSession>(`${AUTH_PATH}/refresh`, { method: 'POST' })
    .then((session) => {
      applySession(session);
      return session;
    })
    .catch(() => {
      if (sessionOver()) return waitForReauth();
      applySession(null, ended);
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
