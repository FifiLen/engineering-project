import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Redakcja logów (ADR 0086, S14). Log nie zawiera tokenów z adresów (zaproszenie, `?exp&sig` plików), nagłówków
 * `authorization` i `cookie` ani wartości z błędów bazy (`detail` błędu `pg` ma np. numer telefonu).
 */

/** Trasa jako wzorzec (`/files/:id`) zamiast adresu z wartościami i zapytaniem; nieznana trasa bez szczegółów. */
export function routePattern(request: Pick<FastifyRequest, 'routeOptions'>): string {
  return request.routeOptions?.url ?? '[nieznana trasa]';
}

/** Serializery loggera Fastify (pino): metoda, wzorzec trasy, adres klienta i kod odpowiedzi. */
export const logSerializers = {
  req: (request: FastifyRequest) => ({
    method: request.method,
    route: routePattern(request),
    remoteAddress: request.ip,
  }),
  res: (reply: Pick<FastifyReply, 'statusCode'>) => ({ statusCode: reply.statusCode }),
  err: (error: unknown) => {
    const d = describeError(error);
    return {
      ...d,
      type: String(d.type),
      message: safeMessage(error),
      stack: typeof d.stack === 'string' ? d.stack : '',
    };
  },
};

interface PgErrorShape {
  code: string;
  severity: string;
  constraint?: string;
  table?: string;
  routine?: string;
}

/** Błąd sterownika `pg` (`DatabaseError`): pięcioznakowy SQLSTATE i poziom ważności. */
export function isPgError(error: unknown): error is Error & PgErrorShape {
  return (
    error instanceof Error &&
    typeof (error as Partial<PgErrorShape>).code === 'string' &&
    /^[0-9A-Z]{5}$/.test((error as unknown as PgErrorShape).code) &&
    typeof (error as Partial<PgErrorShape>).severity === 'string'
  );
}

/** Błąd zapytania Drizzle: komunikat `Failed query: … params: …` zawiera wartości parametrów. */
function isDrizzleQueryError(error: unknown): error is Error & { query: string; params: unknown[] } {
  return error instanceof Error && typeof (error as { query?: unknown }).query === 'string' && 'params' in error;
}

/**
 * Opis błędu do logu. Błąd `pg` tylko z `code`, `constraint`, `table` i `routine`: komunikat bazy potrafi zawierać
 * wartość (`invalid input syntax for type uuid: "…"`), a `detail` i `where` zawsze ją mają. Błąd zapytania Drizzle
 * z tekstem zapytania (parametry jako `$1…`) bez wartości i bez komunikatu. Inny błąd z nazwą, komunikatem i stosem.
 */
export function describeError(error: unknown): Record<string, unknown> {
  if (isDrizzleQueryError(error)) {
    const cause = (error as { cause?: unknown }).cause;
    return {
      ...(isPgError(cause) ? describeError(cause) : { type: 'DrizzleQueryError' }),
      query: error.query.slice(0, 500),
    };
  }
  if (isPgError(error)) {
    return {
      type: 'DatabaseError',
      code: error.code,
      ...(error.constraint ? { constraint: error.constraint } : {}),
      ...(error.table ? { table: error.table } : {}),
      ...(error.routine ? { routine: error.routine } : {}),
    };
  }
  if (error instanceof Error) return { type: error.name, message: error.message, stack: error.stack };
  return { type: typeof error };
}

/** Jedna linia do loggera NestJS z opisu błędu (bez wartości z bazy). */
export function errorLogLine(error: unknown): string {
  const d = describeError(error);
  if (d.type === 'DatabaseError' || d.type === 'DrizzleQueryError') {
    return `Błąd bazy ${String(d.code ?? '-')}${['constraint', 'table', 'routine', 'query']
      .filter((k) => d[k])
      .map((k) => ` ${k}=${String(d[k])}`)
      .join('')}`;
  }
  return typeof d.stack === 'string' ? d.stack : `${String(d.type)}: ${String(d.message ?? '')}`;
}

/** Krótki komunikat błędu do linii logu (bez stosu): przy błędzie bazy kod i ograniczenie zamiast wartości. */
export function safeMessage(error: unknown): string {
  const d = describeError(error);
  if (d.type === 'DatabaseError' || d.type === 'DrizzleQueryError') return errorLogLine(error);
  return typeof d.message === 'string' ? d.message : String(d.type);
}
