import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { createDb, createPool } from '@hulajnogi/db';
import { CONFIG, type AppConfig } from '../config.js';
import { safeMessage } from '../common/log-redaction.js';

type Pool = ReturnType<typeof createPool>;

const DB_POOL = Symbol('DB_POOL');
/** Baza Drizzle z packages/db; jedyna droga do danych w API (ADR 0025). */
export const DB = Symbol('DB');

/**
 * API działa jako rola aplikacji bez superużytkownika (ADR 0083): w produkcji superużytkownik zatrzymuje start,
 * w trybie deweloperskim zostaje ostrzeżenie (stare `.env` bez `APP_DB_PASSWORD`).
 */
async function ensureNotSuperuser(pool: Pool, config: AppConfig, logger: Logger): Promise<void> {
  let rows: { su: string; who: string }[];
  try {
    ({ rows } = await pool.query<{ su: string; who: string }>(
      `SELECT current_setting('is_superuser') AS su, current_user AS who`,
    ));
  } catch (error) {
    // Poza produkcją baza może być niedostępna przy starcie (np. generowanie OpenAPI); pula połączy się później.
    if (config.NODE_ENV === 'production') {
      await pool.end();
      throw error;
    }
    logger.warn(`Nie sprawdzono roli bazy: ${safeMessage(error)}`);
    return;
  }
  if (rows[0]?.su !== 'on') return;
  const message = `API łączy się z bazą jako superużytkownik (${rows[0].who}); ustaw APP_DB_PASSWORD (pnpm infra:secrets)`;
  if (config.NODE_ENV === 'production') {
    await pool.end();
    throw new Error(`Nieprawidłowa konfiguracja: ${message}`);
  }
  logger.warn(message);
}

@Global()
@Module({
  providers: [
    {
      provide: DB_POOL,
      inject: [CONFIG],
      useFactory: async (config: AppConfig) => {
        const logger = new Logger('Database');
        const pool = createPool(config.API_DATABASE_URL, (error) =>
          logger.warn(`Zerwane bezczynne połączenie z bazą: ${safeMessage(error)}`),
        );
        await ensureNotSuperuser(pool, config, logger);
        return pool;
      },
    },
    { provide: DB, inject: [DB_POOL], useFactory: (pool: Pool) => createDb(pool) },
  ],
  exports: [DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
