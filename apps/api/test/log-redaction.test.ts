import { describe, expect, it } from 'vitest';
import { describeError, errorLogLine, logSerializers, routePattern, safeMessage } from '../src/common/log-redaction.js';

/** Błąd jak `DatabaseError` sterownika `pg`: komunikat i `detail` zawierają wartości z wiersza. */
function pgError() {
  return Object.assign(new Error('duplicate key value violates unique constraint "users_phone_key"'), {
    code: '23505',
    severity: 'ERROR',
    detail: 'Key (phone)=(+48500100100) already exists.',
    constraint: 'users_phone_key',
    table: 'users',
    routine: '_bt_check_unique',
  });
}

describe('redakcja logów (ADR 0086, S14)', () => {
  it('żądanie w logu: metoda i wzorzec trasy, bez zapytania i nagłówków', () => {
    const request = {
      method: 'GET',
      url: '/files/1?exp=1&sig=tajny-podpis',
      ip: '127.0.0.1',
      headers: { authorization: 'Bearer abc', cookie: 'hj_staff_refresh=xyz' },
      routeOptions: { url: '/files/:id' },
    };
    const logged = logSerializers.req(request as never);
    expect(logged).toEqual({ method: 'GET', route: '/files/:id', remoteAddress: '127.0.0.1' });
    expect(JSON.stringify(logged)).not.toMatch(/sig|Bearer|hj_staff_refresh/);
    expect(routePattern({ routeOptions: undefined } as never)).toBe('[nieznana trasa]');
  });

  it('błąd bazy tylko z kodem, ograniczeniem, tabelą i procedurą', () => {
    const d = describeError(pgError());
    expect(d).toEqual({
      type: 'DatabaseError',
      code: '23505',
      constraint: 'users_phone_key',
      table: 'users',
      routine: '_bt_check_unique',
    });
    expect(errorLogLine(pgError())).not.toContain('+48500100100');
    expect(safeMessage(pgError())).toBe(
      'Błąd bazy 23505 constraint=users_phone_key table=users routine=_bt_check_unique',
    );
  });

  it('błąd zapytania Drizzle bez parametrów i komunikatu, z kodem przyczyny', () => {
    const wrapped = Object.assign(new Error('Failed query: select 1 where phone = $1\nparams: +48500100100'), {
      query: 'select 1 where phone = $1',
      params: ['+48500100100'],
      cause: pgError(),
    });
    expect(describeError(wrapped)).toMatchObject({ code: '23505', query: 'select 1 where phone = $1' });
    expect(safeMessage(wrapped)).not.toContain('+48500100100');
    expect(JSON.stringify(logSerializers.err(wrapped))).not.toContain('+48500100100');
  });

  it('zwykły błąd z komunikatem; wartość nie będąca błędem tylko z typem', () => {
    expect(safeMessage(new Error('Gotenberg 503'))).toBe('Gotenberg 503');
    expect(describeError('tekst')).toEqual({ type: 'string' });
  });
});
