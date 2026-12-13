import fastifyCookie from '@fastify/cookie';
import fastifyMultipart from '@fastify/multipart';
import type { INestApplicationContext, LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { SwaggerModule } from '@nestjs/swagger';
import type { ServerOptions } from 'socket.io';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { originAllowed, registerRateLimit, registerSecurityHeaders } from './common/http-security.js';
import { MULTIPART_LIMITS } from './files/files.controller.js';
import type { AppConfig } from './config.js';
import { buildOpenApiDocument } from './openapi.js';
import { logSerializers } from './common/log-redaction.js';

/** Poziomy NestJS od najważniejszego: `LOG_LEVEL` włącza swój poziom i wszystkie ważniejsze. */
const NEST_LOG_LEVELS: Record<AppConfig['LOG_LEVEL'], LogLevel[]> = {
  error: ['fatal', 'error'],
  warn: ['fatal', 'error', 'warn'],
  info: ['fatal', 'error', 'warn', 'log'],
  debug: ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'],
};

export async function createApp(
  config: AppConfig,
  options: { logger?: boolean } = {},
): Promise<NestFastifyApplication> {
  const logger = options.logger ?? false;
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(config),
    new FastifyAdapter({
      // Log żądań bez adresu z zapytaniem i bez nagłówków: metoda, wzorzec trasy, adres klienta, kod (ADR 0086, S14).
      logger: logger ? { level: config.LOG_LEVEL, serializers: logSerializers } : false,
      // Fastify przyjmuje też liczbę przeskoków; typ adaptera NestJS jej nie wymienia.
      trustProxy: trustProxy(config.TRUST_PROXY) as boolean | string,
    }),
    // Surowa treść żądania do weryfikacji podpisu webhooka operatora płatności (ADR 0050).
    { logger: logger ? NEST_LOG_LEVELS[config.LOG_LEVEL] : false, rawBody: true },
  );
  await app.register(fastifyCookie);
  // Wysyłka zdjęć (ADR 0057): plik ponad limit jest ucięty (`truncated`), a odrzuca go reguła z core.
  await app.register(fastifyMultipart, { limits: MULTIPART_LIMITS, throwFileSizeLimit: false });
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
  // Panel, strona i wersja web aplikacji działają na innym porcie albo domenie niż API. Dopuszczamy tylko adresy
  // z `CORS_ORIGINS` (poza produkcją porty z `.claude/launch.json`), nie każdy `localhost:*` (ADR 0079, S17).
  app.useWebSocketAdapter(new OriginCheckedIoAdapter(app, config.CORS_ORIGINS));
  app.enableCors({
    origin: config.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    // Ciasteczko sesji panelu (ADR 0035) wymaga poświadczeń w żądaniach z innego portu.
    credentials: true,
    allowedHeaders: ['content-type', 'authorization', 'if-none-match'],
    // ETag treści publicznych (ADR 0062): aplikacja w przeglądarce czyta go przy żądaniu warunkowym; nazwa pliku
    // eksportu listy (ADR 0073) z `content-disposition` dla `saveBlob` w panelu.
    exposedHeaders: ['etag', 'content-disposition', 'retry-after'],
  });
  const fastify = app.getHttpAdapter().getInstance();
  registerSecurityHeaders(fastify, config);
  // Po CORS: odpowiedź 429 też ma nagłówki CORS, więc panel i aplikacja web odczytają kod błędu.
  await registerRateLimit(fastify, config);

  // Dokumentacja interaktywna tylko poza produkcją (S18); kontrakt jest w `docs/kontrakty/openapi.json`.
  if (config.NODE_ENV !== 'production') SwaggerModule.setup('docs', app, () => buildOpenApiDocument(app));
  return app;
}

/** `TRUST_PROXY`: puste = adres z gniazda, `true`, liczba przeskoków albo lista adresów (ADR 0079). */
export function trustProxy(raw: string): boolean | number | string {
  const value = raw.trim();
  if (!value || value === 'false') return false;
  if (value === 'true') return true;
  return /^\d+$/.test(value) ? Number(value) : value;
}

/**
 * Socket.IO z tą samą listą pochodzeń co REST (ADR 0079, S17): przeglądarka spoza listy nie połączy się żadnym
 * transportem. Klienci natywni nie wysyłają `Origin` albo wysyłają adres API.
 */
class OriginCheckedIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly origins: readonly string[],
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions) {
    const configured: Partial<ServerOptions> = {
      ...options,
      cors: { origin: [...this.origins], credentials: true },
      allowRequest: (request, callback) =>
        callback(null, originAllowed(request.headers.origin, request.headers.host, this.origins)),
    };
    return super.createIOServer(port, configured as ServerOptions);
  }
}
