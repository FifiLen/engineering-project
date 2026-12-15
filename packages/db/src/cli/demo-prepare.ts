import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import pg, { Pool } from 'pg';
import {
  createDemoCustomer,
  DEMO_ADMIN,
  DEMO_CUSTOMER,
  DEMO_DATABASE,
  DEMO_STAFF,
  demoDatabaseName,
  demoInvitations,
  DemoRefusedError,
  type DemoInvitation,
} from '../demo.js';
import { checkHistory } from '../history/checks.js';
import { generateHistory, HistoryRefusedError } from '../history/generator.js';
import { runMigrations } from '../migrator.js';
import { missingCoordinates, readPlaces } from '../places.js';
import { seedDatabase } from '../seed.js';
import { databaseUrl, nodeEnv, refuseInProduction } from './env.js';
import { contentFiles, seedDocuments } from './seed-input.js';

/**
 * Baza demonstracyjna na obronę (ADR 0082):
 *   pnpm demo:prepare [--force] [--database hulajnogi_demo] [--fleet 40] [--days 90] [--rides-per-day 200]
 *                     [--seed 2026] [--panel-url http://localhost:3002]
 *   pnpm demo:prepare --links   nowe linki aktywacji kont demonstracyjnych bez hasła
 * Nowa baza obok roboczej: migracje, dane startowe bez przykładowych przejazdów, generator historii, konta
 * operatorów w czterech rolach (linki aktywacji w terminalu), klient pokazowy z saldem i konta brokera MQTT.
 */
const repoRoot = join(import.meta.dirname, '..', '..', '..', '..');
const usage =
  'Użycie: pnpm demo:prepare [--force] [--database <nazwa>_demo] [--fleet 40] [--days 90] [--rides-per-day 200] ' +
  '[--seed 2026] [--panel-url <adres panelu>] albo pnpm demo:prepare --links';

function printInvitations(invitations: DemoInvitation[], panelUrl: string): void {
  if (invitations.length === 0) {
    console.log('Wszystkie konta demonstracyjne są już aktywne (mają hasło i TOTP).');
    return;
  }
  console.log('\nLinki aktywacji (hasło i TOTP ustawia osoba z linku; każdy link działa raz):');
  for (const invitation of invitations) {
    console.log(
      `\n  ${invitation.role}: ${invitation.name} <${invitation.email}>, ważny do ${invitation.expiresAt.toISOString()}\n` +
        `  ${panelUrl}/admin/aktywacja#token=${invitation.token}`,
    );
  }
}

async function main() {
  refuseInProduction('pnpm demo:prepare');
  const { values } = parseArgs({
    options: {
      database: { type: 'string', default: DEMO_DATABASE },
      force: { type: 'boolean', default: false },
      links: { type: 'boolean', default: false },
      fleet: { type: 'string', default: '40' },
      days: { type: 'string', default: '90' },
      'rides-per-day': { type: 'string', default: '200' },
      seed: { type: 'string', default: '2026' },
      'panel-url': { type: 'string', default: 'http://localhost:3002' },
    },
  });
  const fleet = Number(values.fleet);
  const days = Number(values.days);
  const ridesPerDay = Number(values['rides-per-day']);
  const seed = Number(values.seed);
  if (![fleet, days, seed].every(Number.isInteger) || !Number.isFinite(ridesPerDay) || fleet < 1) {
    console.error(usage);
    process.exit(1);
  }
  const panelUrl = values['panel-url'].replace(/\/$/, '');
  const base = new URL(databaseUrl());
  const database = demoDatabaseName(values.database, base.pathname.slice(1));
  const url = new URL(base);
  url.pathname = `/${database}`;
  const adminUrl = new URL(base);
  adminUrl.pathname = '/postgres';

  const admin = new Pool({ connectionString: adminUrl.toString() });
  let exists: boolean;
  try {
    exists = (await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])).rowCount === 1;
    if (values.links) {
      if (!exists) throw new DemoRefusedError(`Baza ${database} nie istnieje. Uruchom najpierw: pnpm demo:prepare`);
    } else if (exists && !values.force) {
      throw new DemoRefusedError(
        `Baza ${database} już istnieje. --force usuwa ją i tworzy od nowa; --links daje tylko nowe linki aktywacji.`,
      );
    } else {
      if (exists) {
        console.log(`Usuwam bazę ${database} (--force).`);
        await admin.query(`DROP DATABASE ${pg.escapeIdentifier(database)} WITH (FORCE)`);
      }
      await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(database)}`);
    }
  } finally {
    await admin.end();
  }

  const pool = new Pool({ connectionString: url.toString() });
  try {
    if (values.links) {
      console.log(`Baza: ${url.host}/${database}.`);
      printInvitations(await demoInvitations(pool), panelUrl);
      return;
    }
    const started = Date.now();
    console.log(`Baza: ${url.host}/${database}; flota ${fleet}, ${days} dób, ${ridesPerDay} przejazdów na dobę.`);

    console.log('\n▸ Migracje');
    await runMigrations(pool);

    console.log('\n▸ Dane startowe (bez przykładowych przejazdów)');
    const places = readPlaces();
    const missing = missingCoordinates(places);
    if (missing.length)
      throw new DemoRefusedError(`Brak współrzędnych dla: ${missing.join(', ')}. Uruchom: pnpm db:places`);
    const files = contentFiles();
    try {
      const summary = await seedDatabase(pool, {
        places,
        fleetSize: fleet,
        sampleRentals: 0,
        sampleOperations: true,
        contentFiles: files?.files,
        admin: DEMO_ADMIN,
        staff: DEMO_STAFF,
        documents: seedDocuments(),
      });
      console.log(`  ${summary.zones} stref, ${summary.scootersTotal} hulajnóg.`);
    } finally {
      files?.close();
    }

    console.log(`\n▸ Dane historyczne (ziarno ${seed})`);
    const history = await generateHistory(pool, {
      days,
      ridesPerDay,
      seed,
      nodeEnv: nodeEnv(),
      onDay: ({ index, total }) => {
        if (index % 15 === 14 || index === total - 1) console.log(`  doba ${index + 1}/${total}`);
      },
    });
    const rides = history.rows.rentals ?? 0;
    console.log(
      `  ${rides} przejazdów, ${history.rows.users ?? 0} klientów w ${(history.elapsedMs / 1000).toFixed(0)} s.`,
    );
    const checks = await checkHistory(pool);
    const failed = checks.filter((c) => c.violations > 0);
    for (const check of failed) console.error(`  BŁĄD ${check.name} (${check.violations})`);
    if (failed.length) throw new DemoRefusedError('Kontrola spójności danych historycznych nie przeszła.');
    console.log(`  Kontrola spójności: ${checks.length} z ${checks.length} bez błędów.`);

    console.log('\n▸ Klient pokazowy');
    const customer = await createDemoCustomer(pool);
    console.log(
      `  ${DEMO_CUSTOMER.name}, ${DEMO_CUSTOMER.phone}, saldo ${(customer.balance / 100).toFixed(2).replace('.', ',')} zł ` +
        '(kod SMS w logu API).',
    );

    console.log('\n▸ Konta brokera MQTT (pnpm infra:mqtt-users)');
    const mqtt = spawnSync('node', ['infra/scripts/mqtt-users.mjs'], { cwd: repoRoot, stdio: 'inherit' });
    if (mqtt.status !== 0) {
      console.warn('  Nie udało się odświeżyć kont brokera. Po `pnpm infra:up` uruchom: pnpm infra:mqtt-users');
    }

    printInvitations(await demoInvitations(pool), panelUrl);
    console.log(
      `\nGotowe w ${((Date.now() - started) / 1000).toFixed(0)} s. Dalej: docs/obrona/scenariusz-demo.md ` +
        `(konfiguracje demo-api, demo-simulator z SIM_FLEET_SIZE=${fleet}, demo-web, demo-mobile-web).`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  if (error instanceof DemoRefusedError || error instanceof HistoryRefusedError) {
    console.error(`Nie przygotowano bazy demonstracyjnej: ${error.message}`);
    process.exit(1);
  }
  console.error(error);
  process.exit(1);
});
