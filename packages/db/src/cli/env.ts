import { join } from 'node:path';

/** Wczytuje .env z katalogu głównego repozytorium; zmienne ustawione w powłoce mają pierwszeństwo. */
function loadRootEnv(path: string) {
  try {
    process.loadEnvFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

loadRootEnv(join(import.meta.dirname, '..', '..', '..', '..', '.env'));

export function requireEnv(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Brak zmiennej środowiskowej ${name}. Uruchom pnpm infra:secrets (tworzy i uzupełnia .env).`);
  }
  return value;
}

export const databaseUrl = () => requireEnv('DATABASE_URL');

/** Tryb domyślnie produkcyjny jak w API (ADR 0084); `.env` z `.env.example` ma `NODE_ENV=development`. */
export const nodeEnv = () => process.env.NODE_ENV || 'production';

/** Polecenia z danymi deweloperskimi (seed, generator historii) nie działają w produkcji (ADR 0084). */
export function refuseInProduction(command: string): void {
  if (nodeEnv() !== 'production') return;
  console.error(
    `${command} nie działa przy NODE_ENV=production (domyślnie, gdy zmienna jest pusta). ` +
      'W środowisku deweloperskim ustaw NODE_ENV=development w .env.',
  );
  process.exit(1);
}
