/**
 * Środowisko pomiarów (ADR 0077): `.env` z katalogu głównego (zmienne z powłoki mają pierwszeństwo), adres API
 * i brokera oraz blokady: nie w produkcji i tylko na bazie o nazwie kończącej się na `_load`.
 */
import { join } from 'node:path';
import { MQTT_ACCOUNTS, mqttPassword } from '@hulajnogi/shared/mqtt-auth';

export const repoRoot = join(import.meta.dirname, '..', '..', '..');
export const stateDir = join(import.meta.dirname, '..', '.state');
export const resultsDir = join(repoRoot, 'docs', 'obrona', 'pomiary');

try {
  process.loadEnvFile(join(repoRoot, '.env'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

export const LOAD_DB_SUFFIX = '_load';

/** API uruchomione do pomiarów (konfiguracja `api-load`). */
export const apiUrl = (): string => process.env.LOAD_API_URL ?? 'http://localhost:3011';
export const mqttUrl = (): string => process.env.MQTT_URL ?? 'mqtt://localhost:1883';

function mqttSecret(): string {
  const secret = process.env.MQTT_SECRET;
  if (!secret) throw new LoadRefusedError('Brak MQTT_SECRET: broker wymaga kont (ADR 0078), pnpm infra:secrets.');
  return secret;
}

/** Konto tylko do odczytu dla narzędzi pomiarowych (ADR 0078); identyfikator klienta to nazwa konta. */
export const mqttObserverOptions = () => ({
  username: MQTT_ACCOUNTS.observer,
  password: mqttPassword(mqttSecret(), MQTT_ACCOUNTS.observer),
  clientId: MQTT_ACCOUNTS.observer,
});

/** Konto hulajnogi o numerze z tematu (sonda Q7 udaje urządzenie). */
export const mqttScooterOptions = (id: string) => ({
  username: id,
  password: mqttPassword(mqttSecret(), id),
  clientId: id,
});
/** Ten sam sekret co atrapa operatora płatności w API (`apps/api/src/config.ts`). */
export const fakeWebhookSecret = (): string => process.env.FAKE_WEBHOOK_SECRET ?? 'whsec_fake_dev_only_not_a_secret';

export class LoadRefusedError extends Error {}

/** `DATABASE_URL` bazy pomiarowej; odmowa w produkcji i dla bazy bez przyrostka `_load`. */
export function loadDatabaseUrl(): URL {
  if (process.env.NODE_ENV === 'production')
    throw new LoadRefusedError('Pomiary nie działają przy NODE_ENV=production.');
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new LoadRefusedError('Brak DATABASE_URL bazy pomiarowej (np. …/hulajnogi_load).');
  const url = new URL(raw);
  const name = url.pathname.replace(/^\//, '');
  if (!name.endsWith(LOAD_DB_SUFFIX)) {
    throw new LoadRefusedError(
      `Baza „${name}” nie jest bazą pomiarową: nazwa musi kończyć się na ${LOAD_DB_SUFFIX} (ADR 0077).`,
    );
  }
  return url;
}

/** Komunikat odmowy bez stosu wywołań; inne błędy z pełnym opisem. */
export function exitOnError(error: unknown): never {
  if (error instanceof LoadRefusedError) console.error(error.message);
  else console.error(error);
  process.exit(1);
}
