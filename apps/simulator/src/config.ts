import { isAbsolute, join, resolve } from 'node:path';
import { z } from 'zod';

const repoRoot = join(import.meta.dirname, '..', '..', '..');

/**
 * Ścieżka pliku: względna liczy się od katalogu głównego repozytorium, nie od katalogu procesu. `pnpm --filter`
 * uruchamia symulator w `apps/simulator`, więc `apps/simulator/.state/fleet-demo.json` z `.claude/launch.json`
 * trafiała wcześniej do `apps/simulator/apps/simulator/.state/`.
 */
const repoPath = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((path) => (isAbsolute(path) ? path : resolve(repoRoot, path)));

const envSchema = z.object({
  MQTT_URL: z.string().default('mqtt://localhost:1883'),
  /**
   * Sekret haseł kont brokera (ADR 0078): hulajnoga loguje się numerem, sterowanie kontem `simulator`. Bez niego
   * symulator nie startuje (`main.ts`); pusty w `.env` oznacza brak.
   */
  MQTT_SECRET: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(32).optional()),
  /** Keepalive połączenia hulajnogi (s): broker wykrywa zerwanie po 1,5 × keepalive (ADR 0078, pomiar Q7). */
  SIM_KEEPALIVE_S: z.coerce.number().int().min(5).max(300).default(15),
  OSRM_URL: z.url().default('http://localhost:5000'),
  /** API dla wirtualnego klienta: strefy z `GET /zones` (ADR 0046); część hulajnogi zna tylko MQTT. */
  SIM_API_URL: z.url().default('http://localhost:3001'),
  SIM_FLEET_SIZE: z.coerce.number().int().min(1).max(5000).default(40),
  SIM_TELEMETRY_INTERVAL_MS: z.coerce.number().int().min(500).default(5000),
  /**
   * Przejazdy pokazowe na godzinę dla całej floty; domyślnie wyłączone, bo przejazdy tworzy API (ADR 0039).
   * Pokazowa hulajnoga ma w bazie status AVAILABLE, więc włączamy je tylko do pokazu samej telemetrii.
   */
  SIM_RIDES_PER_HOUR: z.coerce.number().min(0).max(10_000).default(0),
  /** Miejsca z danych startowych (sprawdzone współrzędne Rybnika): pozycje startowe floty i strefy zapasowe bez API. */
  SIM_PLACES_FILE: repoPath(join('packages', 'db', 'seed', 'rybnik-places.json')),
  /** Stan hulajnóg (pozycja, bateria) zapisywany między uruchomieniami. */
  SIM_STATE_FILE: repoPath(join('apps', 'simulator', '.state', 'fleet.json')),
  /** Plik sterujący do demo: hulajnogi offline i bez potwierdzeń (ADR 0039), cele `goto` (ADR 0046). */
  SIM_CONTROL_FILE: repoPath(join('apps', 'simulator', '.state', 'control.json')),
  SIM_FIRMWARE: z.string().default('v2.4.1'),
});

/** Wczytuje .env z katalogu głównego repozytorium; zmienne ustawione w powłoce mają pierwszeństwo. */
export function loadRootEnv(path = join(repoRoot, '.env')): void {
  try {
    process.loadEnvFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

export type SimulatorConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): SimulatorConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new Error(`Nieprawidłowa konfiguracja symulatora:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}
