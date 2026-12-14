import fastifyRateLimit from '@fastify/rate-limit';
import { DomainError } from '@hulajnogi/core';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { JwtCodec } from '../auth/crypto/jwt.js';
import type { AppConfig } from '../config.js';
import type { ApiErrorBody } from './api-error.js';

/**
 * Limity żądań, nagłówki bezpieczeństwa i sprawdzanie pochodzenia (ADR 0079; S6, S7, S17, S18 z przeglądu
 * bezpieczeństwa). Mechanizm HTTP, bez reguł biznesowych: limity i adresy przychodzą z konfiguracji.
 */

const RATE_WINDOW_MS = 60_000;

/** Punkty logowania: limit na adres (`RATE_LIMIT_AUTH_PER_MIN`), także dla żądań z tokenem. */
export const AUTH_RATE_LIMITED_ROUTES: ReadonlySet<string> = new Set([
  'POST /auth/otp',
  'POST /auth/otp/verify',
  'POST /auth/refresh',
  'POST /admin/auth/login',
  'POST /admin/auth/totp',
  'POST /admin/auth/refresh',
  'POST /admin/auth/reauth',
  'POST /admin/auth/invitations/inspect',
  'POST /admin/auth/invitations/accept',
]);

/** Bez limitu: webhook chroni podpis, a `/health` odpowiada z pamięci. */
export const RATE_UNLIMITED_ROUTES: ReadonlySet<string> = new Set(['POST /payments/webhooks/stripe', 'GET /health']);

function routeKey(request: FastifyRequest): string {
  // Fastify obsługuje `HEAD` trasą `GET`, więc liczymy je razem.
  const method = request.method === 'HEAD' ? 'GET' : request.method;
  return `${method} ${request.routeOptions.url ?? request.url.split('?')[0]}`;
}

/**
 * Klucz limitu: punkty logowania na adres, reszta na tożsamość z poprawnego tokenu dostępu (`staff:{id}`,
 * `user:{id}`), a bez tokenu albo z niepoprawnym tokenem na adres. Podpis HS256 sprawdzamy tu, przed strażnikiem
 * dostępu; sesję w bazie sprawdza dopiero strażnik (ADR 0080).
 */
export function rateLimitKey(request: FastifyRequest, jwt: JwtCodec, now = new Date()): string {
  if (AUTH_RATE_LIMITED_ROUTES.has(routeKey(request))) return `auth:${request.ip}`;
  const header = request.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) {
    for (const [type, prefix] of [
      ['staff', 'staff'],
      ['customer', 'user'],
    ] as const) {
      try {
        return `${prefix}:${jwt.verify(token, type, now).sub}`;
      } catch {
        // Inny rodzaj tokenu albo niepoprawny podpis: sprawdzamy dalej, a na końcu liczymy po adresie.
      }
    }
  }
  return `ip:${request.ip}`;
}

/** `429 RATE_LIMITED` z `Retry-After` w formacie błędów API. */
export async function registerRateLimit(fastify: FastifyInstance, config: AppConfig): Promise<void> {
  if (!config.RATE_LIMIT_ENABLED) return;
  await fastify.register(fastifyRateLimit, { global: false, cache: 10_000 });
  const jwt = new JwtCodec(config.JWT_SECRET);
  const limiter = fastify.createRateLimit({
    timeWindow: RATE_WINDOW_MS,
    keyGenerator: (request) => rateLimitKey(request, jwt),
    max: (_request, key) => (key.startsWith('auth:') ? config.RATE_LIMIT_AUTH_PER_MIN : config.RATE_LIMIT_PER_MIN),
  });
  fastify.addHook('onRequest', async (request, reply) => {
    if (request.method === 'OPTIONS' || RATE_UNLIMITED_ROUTES.has(routeKey(request))) return;
    const result = await limiter(request);
    if (result.isAllowed) return;
    reply.header('x-ratelimit-limit', result.max);
    reply.header('x-ratelimit-remaining', result.remaining);
    reply.header('x-ratelimit-reset', result.ttlInSeconds);
    if (!result.isExceeded) return;
    reply.header('retry-after', result.ttlInSeconds);
    const body: ApiErrorBody = {
      code: 'RATE_LIMITED',
      message: 'RATE_LIMITED',
      details: { reason: 'REQUESTS_PER_MINUTE', retryAfterSeconds: result.ttlInSeconds },
    };
    return reply.code(429).send(body);
  });
}

/**
 * Nagłówki każdej odpowiedzi API (S7, S18). Obrazy biblioteki mediów są dla strony i wersji web aplikacji z innego
 * portu albo domeny, więc mają `Cross-Origin-Resource-Policy: cross-origin`. Pliki i media otwarte wprost
 * w przeglądarce nie wykonają skryptu (`sandbox`).
 */
export function registerSecurityHeaders(fastify: FastifyInstance, config: AppConfig): void {
  const production = config.NODE_ENV === 'production';
  fastify.addHook('onSend', async (request, reply, payload) => {
    const path = request.url.split('?')[0]!;
    const media = path.startsWith('/media/');
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('x-frame-options', 'DENY');
    reply.header('cross-origin-resource-policy', media ? 'cross-origin' : 'same-site');
    if (media || path.startsWith('/files/')) reply.header('content-security-policy', "default-src 'none'; sandbox");
    if (production) reply.header('strict-transport-security', 'max-age=31536000');
    return payload;
  });
}

/**
 * Czy żądanie z przeglądarki przyszło z dopuszczonego adresu. Brak nagłówka `Origin` to klient spoza przeglądarki
 * (aplikacja natywna); `Origin` równy adresowi API wysyła natywny WebSocket na iOS.
 */
export function originAllowed(
  origin: string | undefined,
  host: string | undefined,
  allowed: readonly string[],
): boolean {
  if (!origin) return true;
  if (allowed.includes(origin)) return true;
  try {
    return host !== undefined && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Odświeżenie i wylogowanie panelu (S17): ciasteczko `SameSite=Strict` nie rozróżnia portów, więc wymagamy
 * nagłówka `Origin` z listy `CORS_ORIGINS`. Panel zawsze go wysyła (żądanie `POST` z innego portu albo domeny).
 */
export function ensurePanelOrigin(origin: string | undefined, allowed: readonly string[]): void {
  if (!origin || !allowed.includes(origin)) throw new DomainError('ORIGIN_NOT_ALLOWED');
}
