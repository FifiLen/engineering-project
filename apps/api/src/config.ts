import { z } from 'zod';

const booleanFlag = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')
  .or(z.boolean());

/** Pusta wartość z `.env` (np. `JWT_SECRET=`) oznacza brak zmiennej. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const envSchema = z.object({
  /**
   * Tryb domyślnie produkcyjny (ADR 0084): wartości deweloperskie działają tylko przy jawnym `development` albo
   * `test` (`.env.example` ma `NODE_ENV=development`).
   */
  NODE_ENV: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(['development', 'test', 'production']).default('production'),
  ),
  /** Baza właściciela schematu: migracje, seed, CLI i testy. API łączy się przez `API_DATABASE_URL` (ADR 0083). */
  DATABASE_URL: z.url().default('postgres://hulajnogi:hulajnogi@localhost:5432/hulajnogi'),
  /**
   * Połączenie API z rolą aplikacji bez superużytkownika (ADR 0083). Puste: `DATABASE_URL` z kontem `APP_DB_USER`
   * i hasłem `APP_DB_PASSWORD` (ta sama baza, więc konfiguracje z inną bazą w `DATABASE_URL` działają bez zmian);
   * bez hasła roli API łączy się kontem z `DATABASE_URL` (w produkcji superużytkownik zatrzymuje start).
   */
  API_DATABASE_URL: optional(z.url()),
  APP_DB_USER: z.string().min(1).default('hulajnogi_app'),
  APP_DB_PASSWORD: optional(z.string().min(1)),
  API_PORT: z.coerce.number().int().positive().default(3001),
  /**
   * Adres nasłuchu (ADR 0083, 0084): domyślnie tylko pętla zwrotna. Telefon w sieci lokalnej (development build
   * na urządzeniu) wymaga świadomego `0.0.0.0`.
   */
  API_HOST: z.string().min(1).default('127.0.0.1'),
  /**
   * Poziom logów Fastify (pino) i NestJS. Pomiary wydajności (ADR 0077) uruchamiają API z `warn`, bo log każdego
   * żądania na standardowe wyjście zniekształca czasy; przy `warn` nie ma też kodu SMS w logu.
   */
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  /**
   * Adresy panelu, strony i wersji web aplikacji dopuszczone przez CORS, bramkę Socket.IO i sprawdzenie `Origin`
   * przy odświeżeniu sesji panelu (po przecinku; ADR 0079). Puste poza produkcją: porty z `.claude/launch.json`
   * (`DEV_ORIGINS`); w produkcji wymagane.
   */
  CORS_ORIGINS: z.string().default(''),
  /**
   * Limity żądań (ADR 0079): punkty logowania na adres, reszta na tożsamość z tokenu (bez tokenu na adres).
   * Puste = włączone poza `NODE_ENV=test`: testy API działają bez limitów, a osobny test włącza je wprost.
   */
  RATE_LIMIT_ENABLED: optional(booleanFlag),
  RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(600),
  RATE_LIMIT_AUTH_PER_MIN: z.coerce.number().int().positive().default(10),
  /**
   * `trustProxy` Fastify za serwerem pośredniczącym (ADR 0079): puste = adres z gniazda, `true`, liczba
   * przeskoków albo lista adresów po przecinku. Od tego zależy adres w limitach żądań.
   */
  TRUST_PROXY: z.string().default(''),
  MQTT_URL: z.string().default('mqtt://localhost:1883'),
  /** Sekret, z którego powstają hasła kont brokera (ADR 0078); w produkcji wymagany. */
  MQTT_SECRET: optional(z.string().min(32)),
  /**
   * Konto backendu w brokerze (ADR 0078). Identyfikatorem klienta jest nazwa konta (`use_username_as_clientid`),
   * więc sesja trwała backendu (ADR 0033) jest pod `backend`, a dwa API na jednym brokerze wypierają się nawzajem.
   */
  MQTT_USERNAME: z.string().min(1).default('backend'),
  /** Testy API działają bez brokera: wiadomości podaje test, a publikacje są tylko zapisywane. */
  MQTT_ENABLED: booleanFlag.default(true),
  /** Okno zbierania telemetrii przed zapisem do bazy i wysłaniem do panelu (ADR 0033). */
  TELEMETRY_FLUSH_MS: z.coerce.number().int().min(100).max(10_000).default(1000),
  /** Podpis tokenów dostępowych JWT (ADR 0035); w produkcji wymagany. */
  JWT_SECRET: optional(z.string().min(32)),
  /** Klucz AES-256-GCM sekretów TOTP: 32 bajty w base64 (ADR 0035); w produkcji wymagany. */
  TOTP_ENCRYPTION_KEY: optional(
    z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'Klucz musi mieć 32 bajty w base64'),
  ),
  /** Adres panelu w linkach zaproszeń operatorów. */
  PANEL_URL: z.url().default('http://localhost:3000'),
  /** Adres strony w kodach QR hulajnóg (ADR 0041); domena zależy od nazwy marki. */
  PUBLIC_SITE_URL: z.url().default('http://localhost:3000'),
  /**
   * Zadania w tle pg-boss (ADR 0037). Testy API wyłączają kolejkę: zaplanowane zadania są tylko
   * zapisywane, a test wywołuje ich obsługę bezpośrednio.
   */
  JOBS_ENABLED: booleanFlag.default(true),
  /** Trasy dla klienta (ADR 0048): OSRM z profilem rowerowym i pieszym; bez OSRM linia prosta. */
  OSRM_URL: z.url().default('http://localhost:5000'),
  OSRM_FOOT_URL: z.url().default('http://localhost:5002'),
  /** Wyszukiwanie miejsc (ADR 0045); własna instancja Photon to tylko zmiana adresu. */
  PHOTON_URL: z.url().default('https://photon.komoot.io'),
  /**
   * Operator płatności (ADR 0050): atrapa w procesie (testy, CI, demo bez sieci) albo Stripe w trybie
   * testowym po wpisaniu kluczy do `.env`. Kluczy nie ma w repozytorium.
   */
  PAYMENT_PROVIDER: z.enum(['fake', 'stripe']).default('fake'),
  STRIPE_SECRET_KEY: optional(z.string()),
  STRIPE_PUBLISHABLE_KEY: optional(z.string()),
  STRIPE_WEBHOOK_SECRET: optional(z.string()),
  /** BLIK przez Stripe (D2); działa w trybie testowym dla konta w PLN. */
  STRIPE_BLIK: booleanFlag.default(true),
  /** Podpis webhooków atrapy (ten sam schemat co `Stripe-Signature`). */
  FAKE_WEBHOOK_SECRET: z.string().min(16).default('whsec_fake_dev_only_not_a_secret'),
  /** `http`: atrapa wysyła webhooki do API po opóźnieniu; `manual`: test pobiera je i wysyła sam. */
  FAKE_WEBHOOK_DELIVERY: z.enum(['http', 'manual']).default('http'),
  FAKE_WEBHOOK_DELAY_MS: z.coerce.number().int().min(0).max(60_000).default(2000),
  /** Adres punktu webhooka dla atrapy; domyślnie to samo API. */
  FAKE_WEBHOOK_URL: optional(z.url()),
  /**
   * Magazyn plików (ADR 0057): SeaweedFS przez API S3 z `forcePathStyle`, albo pamięć procesu w testach API.
   * Wybór jak `PAYMENT_PROVIDER`; pamięć nie działa w produkcji.
   */
  FILE_STORAGE: z.enum(['s3', 'memory']).default('s3'),
  S3_ENDPOINT: z.url().default('http://localhost:8333'),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1).default('hulajnogi'),
  /** Klucze z `infra/seaweedfs/s3.json`; w produkcji wymagane. */
  S3_ACCESS_KEY: optional(z.string().min(1)),
  S3_SECRET_KEY: optional(z.string().min(1)),
  /**
   * Bramka powiadomień push (ADR 0058): atrapa w procesie (zapis `SENT` i log w API, jak kod SMS) albo Expo Push
   * po skonfigurowaniu projektu EAS przez autora. Token dostępu Expo jest opcjonalny.
   */
  PUSH_PROVIDER: z.enum(['fake', 'expo']).default('fake'),
  /**
   * Bramka SMS (ADR 0084, S13): jedyna to `log` (kod w logu API przy `development`). Produkcja nie wystartuje, dopóki
   * projekt nie ma prawdziwej bramki.
   */
  SMS_PROVIDER: z.enum(['log']).default('log'),
  /** Prefiksy numerów, na które API wysyła kody SMS (po przecinku, ADR 0079); inny numer: `PHONE_NOT_SUPPORTED`. */
  SMS_ALLOWED_PREFIXES: z
    .string()
    .default('+48')
    .transform((v) =>
      v
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().regex(/^\+[1-9]\d{0,3}$/, 'Prefiks w formacie +48')).min(1)),
  EXPO_ACCESS_TOKEN: optional(z.string().min(1)),
  /**
   * Sterowanie symulatorem z panelu (ADR 0059): domyślnie tylko przy `NODE_ENV=development`; przy `false` punkty
   * `/admin/simulator/*` zwracają 404, a API nie subskrybuje tematów symulatora.
   */
  SIMULATOR_CONTROL_ENABLED: optional(booleanFlag),
  /**
   * Odświeżanie strony na żądanie (ADR 0065, D2): zadanie `site.revalidate` woła `POST {SITE_REVALIDATE_URL}`
   * (Route Handler `/api/revalidate` w apps/web) z sekretem w nagłówku `Authorization`. Puste wyłącza wywołanie
   * (testy, CI); strona odświeża się wtedy sama po 5 min. Dane sprzedawcy na paragonie pochodzą z danych firmy
   * w bazie (ADR 0062), więc zmiennych `SELLER_*` już nie ma.
   */
  SITE_REVALIDATE_URL: optional(z.url()),
  SITE_REVALIDATE_SECRET: optional(z.string().min(32)),
  /**
   * Silnik dokumentów (ADR 0066): Gotenberg (LibreOffice i Chromium za HTTP, port tylko na pętli zwrotnej) albo
   * atrapa w testach API (DOCX naprawdę z docxtemplater, PDF stały). Wybór jak `PAYMENT_PROVIDER`; atrapa nie
   * działa w produkcji.
   */
  DOCUMENT_RENDERER: z.enum(['gotenberg', 'fake']).default('gotenberg'),
  GOTENBERG_URL: z.url().default('http://localhost:3010'),
  /** Limit klienta HTTP konwersji; po nim `RENDER_TIMEOUT` (Gotenberg ma własny `API_TIMEOUT=30s`). */
  GOTENBERG_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),
});

/**
 * Wartości tylko dla `development` i `test` (ADR 0084). W produkcji brak sekretu albo sekret równy jednej z nich
 * zatrzymuje start, żeby tokeny nie były podpisane kluczem znanym z repozytorium.
 */
const DEV_JWT_SECRET = 'dev-only-jwt-secret-not-for-production-use';
const DEV_TOTP_KEY = Buffer.alloc(32, 7).toString('base64');
/** Dawne klucze SeaweedFS z repozytorium (przed ADR 0083); dziś klucze generuje `pnpm infra:secrets`. */
const DEV_S3_KEYS = { access: 'hulajnogi', secret: 'hulajnogi-dev-secret' };

/**
 * Pochodzenia dopuszczone poza produkcją przy pustym `CORS_ORIGINS`: porty panelu, strony i wersji web aplikacji
 * z `.claude/launch.json` (ADR 0079, S17) zamiast każdego `localhost:*`.
 */
export const DEV_ORIGINS = [3000, 3002, 3006, 3007, 3009, 8081, 8082].flatMap((port) => [
  `http://localhost:${port}`,
  `http://127.0.0.1:${port}`,
]);

/** Lista z `CORS_ORIGINS`; poza produkcją pusta lista oznacza `DEV_ORIGINS`. */
export function corsOrigins(raw: string, nodeEnv: string): string[] {
  const list = raw
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return list.length === 0 && nodeEnv !== 'production' ? DEV_ORIGINS : list;
}

type ParsedEnv = z.infer<typeof envSchema>;
export type AppConfig = Omit<
  ParsedEnv,
  | 'CORS_ORIGINS'
  | 'JWT_SECRET'
  | 'TOTP_ENCRYPTION_KEY'
  | 'S3_ACCESS_KEY'
  | 'S3_SECRET_KEY'
  | 'SIMULATOR_CONTROL_ENABLED'
  | 'RATE_LIMIT_ENABLED'
  | 'API_DATABASE_URL'
  | 'APP_DB_PASSWORD'
> & {
  /** Dopuszczone pochodzenia (ADR 0079): `CORS_ORIGINS` albo poza produkcją `DEV_ORIGINS`. */
  CORS_ORIGINS: string[];
  /** Adres, którym łączy się API (rola aplikacji, ADR 0083). */
  API_DATABASE_URL: string;
  SIMULATOR_CONTROL_ENABLED: boolean;
  RATE_LIMIT_ENABLED: boolean;
  JWT_SECRET: string;
  TOTP_ENCRYPTION_KEY: string;
  S3_ACCESS_KEY: string;
  S3_SECRET_KEY: string;
};

/** Konfiguracja z zmiennych środowiskowych, sprawdzana przy starcie (błąd = brak startu). */
export function loadConfig(env: NodeJS.ProcessEnv | Record<string, unknown> = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Nieprawidłowa konfiguracja:\n${z.prettifyError(parsed.error)}`);
  }
  const data = parsed.data;
  // z.preprocess traci typ wyniku; po walidacji to napis albo brak wartości.
  const jwtSecret = data.JWT_SECRET as string | undefined;
  const totpKey = data.TOTP_ENCRYPTION_KEY as string | undefined;
  const s3Access = data.S3_ACCESS_KEY as string | undefined;
  const s3Secret = data.S3_SECRET_KEY as string | undefined;
  checkPaymentConfig(data);
  if (data.SITE_REVALIDATE_URL && !data.SITE_REVALIDATE_SECRET) {
    throw new Error(
      'Nieprawidłowa konfiguracja: SITE_REVALIDATE_URL wymaga SITE_REVALIDATE_SECRET (co najmniej 32 znaki)',
    );
  }
  if (data.NODE_ENV === 'production') checkProductionConfig(data);
  const simulatorControl = data.SIMULATOR_CONTROL_ENABLED as boolean | undefined;
  const { APP_DB_PASSWORD: appDbPassword, ...rest } = data;
  return {
    ...rest,
    CORS_ORIGINS: corsOrigins(data.CORS_ORIGINS, data.NODE_ENV),
    API_DATABASE_URL: apiDatabaseUrl(
      data.DATABASE_URL,
      data.API_DATABASE_URL as string | undefined,
      data.APP_DB_USER,
      appDbPassword as string | undefined,
    ),
    SIMULATOR_CONTROL_ENABLED: simulatorControl ?? data.NODE_ENV === 'development',
    RATE_LIMIT_ENABLED: (data.RATE_LIMIT_ENABLED as boolean | undefined) ?? data.NODE_ENV !== 'test',
    // W produkcji wartości są sprawdzone wyżej; zastępcze działają tylko w `development` i `test`.
    JWT_SECRET: jwtSecret ?? DEV_JWT_SECRET,
    TOTP_ENCRYPTION_KEY: totpKey ?? DEV_TOTP_KEY,
    S3_ACCESS_KEY: s3Access ?? DEV_S3_KEYS.access,
    S3_SECRET_KEY: s3Secret ?? DEV_S3_KEYS.secret,
  };
}

/**
 * Produkcja (ADR 0084): każdy sekret ustawiony i różny od wartości deweloperskich, bez atrap i bez bramki SMS
 * do logu. Komunikat wymienia wszystkie problemy naraz.
 */
function checkProductionConfig(data: ParsedEnv): void {
  const problems: string[] = [];
  const secret = (name: string, value: unknown, devValues: string[]) => {
    if (typeof value !== 'string' || value === '') problems.push(`brak ${name}`);
    else if (devValues.includes(value)) problems.push(`${name} ma wartość deweloperską z repozytorium`);
  };
  secret('JWT_SECRET', data.JWT_SECRET, [DEV_JWT_SECRET]);
  secret('TOTP_ENCRYPTION_KEY', data.TOTP_ENCRYPTION_KEY, [DEV_TOTP_KEY]);
  secret('S3_ACCESS_KEY', data.S3_ACCESS_KEY, [DEV_S3_KEYS.access]);
  secret('S3_SECRET_KEY', data.S3_SECRET_KEY, [DEV_S3_KEYS.secret]);
  secret('MQTT_SECRET', data.MQTT_SECRET, []);
  if (data.JWT_SECRET && data.JWT_SECRET === data.TOTP_ENCRYPTION_KEY) {
    problems.push('JWT_SECRET i TOTP_ENCRYPTION_KEY muszą być różne');
  }
  if (!data.CORS_ORIGINS.trim()) problems.push('CORS_ORIGINS: brak adresów panelu i strony');
  if (data.SMS_PROVIDER === 'log') problems.push('SMS_PROVIDER=log wypisuje kody do logu; potrzebna bramka SMS');
  if (data.PUSH_PROVIDER === 'fake') problems.push('atrapa powiadomień push (PUSH_PROVIDER=fake)');
  if (data.PAYMENT_PROVIDER === 'fake') problems.push('atrapa operatora płatności (PAYMENT_PROVIDER=fake)');
  if (data.DOCUMENT_RENDERER === 'fake') problems.push('atrapa silnika dokumentów (DOCUMENT_RENDERER=fake)');
  if (data.FILE_STORAGE === 'memory') problems.push('magazyn plików w pamięci (FILE_STORAGE=memory)');
  if (problems.length > 0) {
    throw new Error(`Nieprawidłowa konfiguracja produkcyjna:\n- ${problems.join('\n- ')}`);
  }
}

/**
 * Wartości deweloperskie w użyciu (ADR 0084): API wypisuje je przy starcie jako ostrzeżenie. Po `pnpm infra:secrets`
 * lista jest pusta, poza bramkami deweloperskimi, które w produkcji zatrzymują start.
 */
export function devValuesInUse(config: AppConfig): string[] {
  const found: string[] = [];
  if (config.JWT_SECRET === DEV_JWT_SECRET) found.push('JWT_SECRET: klucz deweloperski z repozytorium');
  if (config.TOTP_ENCRYPTION_KEY === DEV_TOTP_KEY) found.push('TOTP_ENCRYPTION_KEY: klucz deweloperski z repozytorium');
  if (config.S3_ACCESS_KEY === DEV_S3_KEYS.access || config.S3_SECRET_KEY === DEV_S3_KEYS.secret) {
    found.push('S3_ACCESS_KEY, S3_SECRET_KEY: klucze deweloperskie z repozytorium');
  }
  if (!config.MQTT_SECRET) found.push('MQTT_SECRET: brak');
  if (config.API_DATABASE_URL === config.DATABASE_URL)
    found.push('APP_DB_PASSWORD: brak, API łączy się kontem z DATABASE_URL');
  if (config.SMS_PROVIDER === 'log') found.push('SMS_PROVIDER=log: kody logowania w logu API');
  if (config.PUSH_PROVIDER === 'fake') found.push('PUSH_PROVIDER=fake: powiadomienia tylko w logu');
  if (config.PAYMENT_PROVIDER === 'fake') found.push('PAYMENT_PROVIDER=fake: atrapa operatora płatności');
  return found;
}

/**
 * Projekt nie obsługuje prawdziwych pieniędzy (ADR 0050): klucz `live` zatrzymuje start. Stripe wymaga
 * wszystkich trzech kluczy testowych; atrapę w produkcji odrzuca `checkProductionConfig` (ADR 0051).
 */
function checkPaymentConfig(data: ParsedEnv): void {
  const keys = [data.STRIPE_SECRET_KEY, data.STRIPE_PUBLISHABLE_KEY].filter(Boolean) as string[];
  if (keys.some((k) => /^(sk|pk|rk)_live_/.test(k))) {
    throw new Error('Nieprawidłowa konfiguracja: klucze Stripe w trybie live są niedozwolone, użyj kluczy testowych');
  }
  if (data.PAYMENT_PROVIDER === 'stripe') {
    if (!data.STRIPE_SECRET_KEY?.startsWith('sk_test_') || !data.STRIPE_PUBLISHABLE_KEY?.startsWith('pk_test_')) {
      throw new Error('Nieprawidłowa konfiguracja: PAYMENT_PROVIDER=stripe wymaga kluczy sk_test_ i pk_test_');
    }
    if (!data.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')) {
      throw new Error('Nieprawidłowa konfiguracja: PAYMENT_PROVIDER=stripe wymaga STRIPE_WEBHOOK_SECRET (whsec_)');
    }
  }
}

/**
 * Adres API do bazy (ADR 0083): jawny `API_DATABASE_URL` albo `DATABASE_URL` z kontem roli aplikacji, gdy jest jej
 * hasło. Nazwa bazy, host i parametry zostają z `DATABASE_URL`.
 */
export function apiDatabaseUrl(databaseUrl: string, explicit?: string, user?: string, password?: string): string {
  if (explicit) return explicit;
  if (!user || !password) return databaseUrl;
  const url = new URL(databaseUrl);
  url.username = encodeURIComponent(user);
  url.password = encodeURIComponent(password);
  return url.toString();
}

export const CONFIG = Symbol('CONFIG');
