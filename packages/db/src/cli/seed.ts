import { Pool } from 'pg';
import { missingCoordinates, readPlaces } from '../places.js';
import { inviteExistingStaff } from '../bootstrap.js';
import { seedDatabase } from '../seed.js';
import { databaseUrl, refuseInProduction, requireEnv } from './env.js';
import { contentFiles, seedDocuments } from './seed-input.js';

async function main() {
  refuseInProduction('pnpm db:seed');
  const places = readPlaces();
  const missing = missingCoordinates(places);
  if (missing.length) {
    console.error(`Brak współrzędnych dla: ${missing.join(', ')}. Uruchom najpierw: pnpm db:places`);
    process.exit(1);
  }
  const pool = new Pool({ connectionString: databaseUrl() });
  const panelUrl = requireEnv('PANEL_URL', 'http://localhost:3000');
  const files = contentFiles();
  if (!files) console.log('FILE_STORAGE=memory: dane startowe bez grafik i szablonów wydruków.');
  try {
    const summary = await seedDatabase(pool, {
      places,
      fleetSize: Number(process.env.SEED_FLEET_SIZE ?? 40),
      sampleRentals: Number(process.env.SEED_SAMPLE_RENTALS ?? 12),
      sampleOperations: true,
      contentFiles: files?.files,
      admin: {
        email: requireEnv('SEED_ADMIN_EMAIL', 'admin@hulajnogi.local'),
        name: 'Administrator',
      },
      // Operatorzy deweloperscy bez wspólnego hasła: każde konto dostaje własny link aktywacji (ADR 0084).
      staff: [
        { email: 'dyspozytor@hulajnogi.local', name: 'Marta Wiśniewska', role: 'Dyspozytor' },
        { email: 'serwisant@hulajnogi.local', name: 'Tomasz Nowak', role: 'Serwisant' },
      ],
      documents: seedDocuments(),
    });
    console.log(
      `Dane startowe gotowe: ${summary.zones} stref, ${summary.scootersTotal} hulajnóg (nowych: ${summary.scootersCreated}).`,
    );
    // Link aktywacji tylko raz, przy utworzeniu konta; nowy link dla konta bez hasła daje db:staff:create.
    for (const member of summary.staffCreated.filter((m) => m.invited)) {
      const invitation = await inviteExistingStaff(pool, member.email);
      console.log(
        `\nKonto ${member.email} (${member.name}): link aktywacji ważny do ${invitation.expiresAt.toISOString()}\n` +
          `${panelUrl}/admin/aktywacja#token=${invitation.token}`,
      );
    }
  } finally {
    files?.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
