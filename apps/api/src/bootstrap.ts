import fastifyCookie from '@fastify/cookie';
import fastifyMultipart from '@fastify/multipart';
import type { LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { MULTIPART_LIMITS } from './files/files.controller.js';
import type { AppConfig } from './config.js';
import { buildOpenApiDocument } from './openapi.js';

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
    new FastifyAdapter({ logger: logger ? { level: config.LOG_LEVEL } : false }),
    // Surowa treść żądania do weryfikacji podpisu webhooka operatora płatności (ADR 0050).
    { logger: logger ? NEST_LOG_LEVELS[config.LOG_LEVEL] : false, rawBody: true },
  );
  await app.register(fastifyCookie);
  // Wysyłka zdjęć (ADR 0057): plik ponad limit jest ucięty (`truncated`), a odrzuca go reguła z core.
  await app.register(fastifyMultipart, { limits: MULTIPART_LIMITS, throwFileSizeLimit: false });
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
  // Panel działa na innym porcie niż API; w trybie deweloperskim dopuszczamy każdy localhost.
  const origins = config.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: config.NODE_ENV === 'production' ? origins : [...origins, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    // Ciasteczko sesji panelu (ADR 0035) wymaga poświadczeń w żądaniach z innego portu.
    credentials: true,
    allowedHeaders: ['content-type', 'authorization', 'if-none-match'],
    // ETag treści publicznych (ADR 0062): aplikacja w przeglądarce czyta go przy żądaniu warunkowym; nazwa pliku
    // eksportu listy (ADR 0073) z `content-disposition` dla `saveBlob` w panelu.
    exposedHeaders: ['etag', 'content-disposition'],
  });

  SwaggerModule.setup('docs', app, () => buildOpenApiDocument(app));
  return app;
}
