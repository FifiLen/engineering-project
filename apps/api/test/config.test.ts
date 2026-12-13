/**
 * Konfiguracja domyślnie zamknięta (ADR 0084) i adres API do bazy z rolą aplikacji (ADR 0083).
 */
import { describe, expect, it } from 'vitest';
import { trustProxy } from '../src/bootstrap.js';
import { apiDatabaseUrl, DEV_ORIGINS, devValuesInUse, loadConfig } from '../src/config.js';

const productionSecrets = {
  NODE_ENV: 'production',
  JWT_SECRET: 'j'.repeat(40),
  TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  S3_ACCESS_KEY: 'hj0123456789',
  S3_SECRET_KEY: 's'.repeat(40),
  MQTT_SECRET: 'm'.repeat(40),
};

describe('konfiguracja domyślnie zamknięta (ADR 0084)', () => {
  it('bez NODE_ENV obowiązuje produkcja: brak sekretów zatrzymuje start z listą problemów', () => {
    const error = (() => {
      try {
        loadConfig({ NODE_ENV: '' });
      } catch (e) {
        return (e as Error).message;
      }
      return '';
    })();
    expect(error).toContain('konfiguracja produkcyjna');
    for (const name of ['JWT_SECRET', 'TOTP_ENCRYPTION_KEY', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'MQTT_SECRET']) {
      expect(error).toContain(`brak ${name}`);
    }
    expect(error).toContain('SMS_PROVIDER=log');
    expect(error).toContain('CORS_ORIGINS');
    expect(error).toContain('PUSH_PROVIDER=fake');
  });

  it('w produkcji odrzuca wartości deweloperskie, ten sam klucz JWT i TOTP oraz atrapy', () => {
    const base = { ...productionSecrets, PAYMENT_PROVIDER: 'stripe', STRIPE_SECRET_KEY: 'sk_test_x' };
    const attempt = (env: Record<string, unknown>) => () =>
      loadConfig({ ...base, STRIPE_PUBLISHABLE_KEY: 'pk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x', ...env });
    expect(attempt({ JWT_SECRET: 'dev-only-jwt-secret-not-for-production-use' })).toThrow(/JWT_SECRET ma wartość/);
    expect(attempt({ TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') })).toThrow(/TOTP_ENCRYPTION_KEY ma/);
    expect(attempt({ S3_SECRET_KEY: 'hulajnogi-dev-secret' })).toThrow(/S3_SECRET_KEY ma wartość/);
    const shared = Buffer.alloc(32, 3).toString('base64');
    expect(attempt({ JWT_SECRET: shared, TOTP_ENCRYPTION_KEY: shared })).toThrow(/muszą być różne/);
    expect(attempt({ DOCUMENT_RENDERER: 'fake' })).toThrow(/silnika dokumentów/);
    expect(attempt({ FILE_STORAGE: 'memory' })).toThrow(/w pamięci/);
    // Jedyna bramka SMS to log, więc produkcja nie startuje (S13).
    expect(attempt({ PUSH_PROVIDER: 'expo' })).toThrow(/SMS_PROVIDER=log/);
    expect(attempt({})).toThrow(/PUSH_PROVIDER=fake/);
  });

  it('w trybie deweloperskim działa bez sekretów i wypisuje wartości deweloperskie', () => {
    const config = loadConfig({ NODE_ENV: 'development' });
    expect(config.API_HOST).toBe('127.0.0.1');
    expect(devValuesInUse(config)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^JWT_SECRET/),
        expect.stringMatching(/^TOTP_ENCRYPTION_KEY/),
        expect.stringMatching(/^S3_ACCESS_KEY/),
        expect.stringMatching(/^MQTT_SECRET/),
        expect.stringMatching(/^APP_DB_PASSWORD/),
      ]),
    );
    const filled = loadConfig({ ...productionSecrets, NODE_ENV: 'development', APP_DB_PASSWORD: 'p' });
    expect(devValuesInUse(filled).filter((v) => !/_PROVIDER=/.test(v))).toEqual([]);
  });
});

describe('adres API do bazy (ADR 0083)', () => {
  const owner = 'postgres://hulajnogi:sekret@localhost:5433/hulajnogi_history?sslmode=disable';

  it('podmienia konto na rolę aplikacji i zostawia bazę, host i parametry', () => {
    expect(apiDatabaseUrl(owner, undefined, 'hulajnogi_app', 'a/b@c')).toBe(
      'postgres://hulajnogi_app:a%2Fb%40c@localhost:5433/hulajnogi_history?sslmode=disable',
    );
    const config = loadConfig({ NODE_ENV: 'test', DATABASE_URL: owner, APP_DB_PASSWORD: 'x' });
    expect(new URL(config.API_DATABASE_URL).username).toBe('hulajnogi_app');
    expect(config).not.toHaveProperty('APP_DB_PASSWORD');
  });

  it('jawny API_DATABASE_URL wygrywa, a bez hasła roli zostaje DATABASE_URL', () => {
    expect(apiDatabaseUrl(owner, 'postgres://x:y@db/z', 'hulajnogi_app', 'p')).toBe('postgres://x:y@db/z');
    expect(apiDatabaseUrl(owner, undefined, 'hulajnogi_app', undefined)).toBe(owner);
  });
});

describe('limity, pochodzenia i prefiksy numerów (ADR 0079)', () => {
  it('poza produkcją pusta lista CORS_ORIGINS to porty z launch.json, nie każdy localhost', () => {
    const config = loadConfig({ NODE_ENV: 'development' });
    expect(config.CORS_ORIGINS).toEqual(DEV_ORIGINS);
    expect(config.CORS_ORIGINS).toContain('http://localhost:3002');
    expect(config.CORS_ORIGINS).not.toContain('http://localhost:4444');
    expect(
      loadConfig({ NODE_ENV: 'development', CORS_ORIGINS: 'https://panel.example/ , https://example' }).CORS_ORIGINS,
    ).toEqual(['https://panel.example', 'https://example']);
  });

  it('limity włączone poza testami; prefiksy numerów z listy', () => {
    expect(loadConfig({ NODE_ENV: 'development' }).RATE_LIMIT_ENABLED).toBe(true);
    expect(loadConfig({ NODE_ENV: 'test' }).RATE_LIMIT_ENABLED).toBe(false);
    expect(loadConfig({ NODE_ENV: 'test', RATE_LIMIT_ENABLED: 'true' }).RATE_LIMIT_ENABLED).toBe(true);
    expect(loadConfig({ NODE_ENV: 'development' }).SMS_ALLOWED_PREFIXES).toEqual(['+48']);
    expect(loadConfig({ NODE_ENV: 'development', SMS_ALLOWED_PREFIXES: '+48, +420' }).SMS_ALLOWED_PREFIXES).toEqual([
      '+48',
      '+420',
    ]);
    expect(() => loadConfig({ NODE_ENV: 'development', SMS_ALLOWED_PREFIXES: '48' })).toThrow('Prefiks');
  });

  it('TRUST_PROXY: puste to adres z gniazda, poza tym true, liczba przeskoków albo lista adresów', () => {
    expect(trustProxy('')).toBe(false);
    expect(trustProxy('true')).toBe(true);
    expect(trustProxy('1')).toBe(1);
    expect(trustProxy('10.0.0.1,10.0.0.2')).toBe('10.0.0.1,10.0.0.2');
  });
});
