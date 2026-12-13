#!/usr/bin/env node
/**
 * Sekrety lokalnej infrastruktury (ADR 0083): `pnpm infra:secrets` (woła je też `pnpm infra:up`).
 *
 * 1. Tworzy `.env` z `.env.example`, jeśli go nie ma.
 * 2. Dopisuje `NODE_ENV=development` do starszego `.env` bez trybu (ADR 0084). Uzupełnia puste sekrety (i znane wartości deweloperskie z dawnych wersji repozytorium) losowymi wartościami;
 *    ustawionych nie zmienia. Hasło właściciela bazy przepisuje do `DATABASE_URL`, gdy adres wskazuje bazę z Compose.
 * 3. Generuje do `infra/.generated/` (poza repozytorium) konfigurację SeaweedFS z kluczami z `.env`.
 * 4. Gdy kontener bazy działa, ustawia hasła ról `hulajnogi` i `hulajnogi_app` przez `psql` w kontenerze
 *    (wartości przez standardowe wejście, nie w argumentach). `--wait` czeka na bazę do 90 s.
 *
 * Bez zależności: działa przed `pnpm install`. Nie wypisuje wartości sekretów.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const envPath = join(root, '.env');
const generated = join(root, 'infra', '.generated');
const compose = ['compose', '--env-file', envPath, '-f', join(root, 'infra', 'docker-compose.yml')];
const wait = process.argv.includes('--wait');

const DB_OWNER = 'hulajnogi';
const APP_ROLE = 'hulajnogi_app';

const b64url = (bytes) => () => randomBytes(bytes).toString('base64url');
/** Sekrety i ich generatory. Wartości z listy `weak` to dawne wartości deweloperskie z repozytorium. */
const SECRETS = {
  POSTGRES_PASSWORD: { make: b64url(24), weak: ['hulajnogi'] },
  APP_DB_PASSWORD: { make: b64url(24) },
  S3_ACCESS_KEY: { make: () => `hj${randomBytes(9).toString('hex')}`, weak: ['hulajnogi'] },
  S3_SECRET_KEY: { make: b64url(30), weak: ['hulajnogi-dev-secret'] },
  MQTT_SECRET: { make: b64url(32) },
  JWT_SECRET: { make: b64url(48), weak: ['dev-only-jwt-secret-not-for-production-use'] },
  TOTP_ENCRYPTION_KEY: { make: () => randomBytes(32).toString('base64') },
  SITE_REVALIDATE_SECRET: { make: b64url(32) },
};

function log(message) {
  process.stdout.write(`[infra:secrets] ${message}\n`);
}

// --- .env: odczyt i zmiana z zachowaniem kolejności i komentarzy ---

function readEnv() {
  if (!existsSync(envPath)) {
    copyFileSync(join(root, '.env.example'), envPath);
    log('utworzono .env z .env.example');
  }
  return readFileSync(envPath, 'utf8').split('\n');
}

function getVar(lines, key) {
  const line = lines.find((l) => l.startsWith(`${key}=`));
  return line === undefined ? undefined : line.slice(key.length + 1).trim();
}

function setVar(lines, key, value) {
  const index = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (index >= 0) {
    lines[index] = `${key}=${value}`;
    return;
  }
  // Brakujący klucz (starszy .env): na końcu pliku, przed pustą linią kończącą.
  const end = lines.length > 0 && lines.at(-1) === '' ? lines.length - 1 : lines.length;
  lines.splice(end, 0, `${key}=${value}`);
}

const lines = readEnv();
const changed = [];
// Starszy .env bez trybu: API i CLI bez NODE_ENV działają jak w produkcji (ADR 0084), a ten plik służy do pracy lokalnej.
if (getVar(lines, 'NODE_ENV') === undefined) {
  lines.unshift('NODE_ENV=development');
  changed.push('NODE_ENV');
}
for (const [key, { make, weak = [] }] of Object.entries(SECRETS)) {
  const current = getVar(lines, key);
  if (current && !weak.includes(current)) continue;
  setVar(lines, key, make());
  changed.push(key);
}

// Hasło właściciela w adresie bazy z Compose (konto `hulajnogi` na localhost).
const postgresPassword = getVar(lines, 'POSTGRES_PASSWORD');
const databaseUrl = getVar(lines, 'DATABASE_URL');
if (databaseUrl) {
  const url = new URL(databaseUrl);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (local && decodeURIComponent(url.username) === DB_OWNER && decodeURIComponent(url.password) !== postgresPassword) {
    url.password = encodeURIComponent(postgresPassword);
    setVar(lines, 'DATABASE_URL', url.toString());
    changed.push('DATABASE_URL');
  }
}

if (changed.length > 0) {
  writeFileSync(envPath, lines.join('\n'));
  log(`uzupełniono w .env: ${changed.join(', ')}`);
  if (changed.includes('TOTP_ENCRYPTION_KEY')) {
    log('nowy TOTP_ENCRYPTION_KEY: sekrety TOTP z kluczem deweloperskim przeszyfruj: pnpm db:totp:rekey');
  }
  if (changed.includes('JWT_SECRET')) log('nowy JWT_SECRET: zalogowane sesje trzeba odnowić');
} else {
  log('.env ma wszystkie sekrety');
}

// --- infra/.generated: konfiguracja SeaweedFS ---

function writeGenerated(relative, content) {
  const path = join(generated, relative);
  const before = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  if (before === content) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { mode: 0o600 });
  return true;
}

const s3Changed = writeGenerated(
  'seaweedfs/s3.json',
  `${JSON.stringify(
    {
      identities: [
        {
          name: 'hulajnogi-api',
          credentials: [{ accessKey: getVar(lines, 'S3_ACCESS_KEY'), secretKey: getVar(lines, 'S3_SECRET_KEY') }],
          // Bez `Admin`: API czyta, zapisuje, listuje i taguje pliki w jednym zasobniku.
          actions: ['Read:hulajnogi', 'Write:hulajnogi', 'List:hulajnogi', 'Tagging:hulajnogi'],
        },
      ],
    },
    null,
    2,
  )}\n`,
);

// --- Kontenery: hasła ról i przeładowanie magazynu ---

function docker(args, input) {
  return spawnSync('docker', [...compose, ...args], { input, encoding: 'utf8', cwd: root });
}

function running(service) {
  const result = docker(['ps', '--status', 'running', '-q', service]);
  return result.status === 0 && result.stdout.trim() !== '';
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function databaseReady() {
  const deadline = Date.now() + (wait ? 90_000 : 0);
  for (;;) {
    if (running('postgres') && docker(['exec', '-T', 'postgres', 'pg_isready', '-U', DB_OWNER, '-q']).status === 0) {
      return true;
    }
    if (Date.now() >= deadline) return false;
    sleep(1000);
  }
}

const literal = (value) => `'${String(value).replaceAll("'", "''")}'`;

try {
  execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'ignore' });
} catch {
  log('Docker nie działa: hasła ról ustawi następne pnpm infra:secrets');
  process.exit(0);
}

if (s3Changed && running('seaweedfs')) {
  docker(['restart', 'seaweedfs']);
  log('nowe klucze S3: SeaweedFS uruchomiony ponownie');
}

if (databaseReady()) {
  // Rolę aplikacji tworzy też migracja 0015 (bez hasła); tu powstaje wcześniej, żeby od razu dostać hasło.
  const sql = `
\\set ON_ERROR_STOP on
ALTER ROLE ${DB_OWNER} PASSWORD ${literal(postgresPassword)};
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN
        CREATE ROLE ${APP_ROLE} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;
ALTER ROLE ${APP_ROLE} PASSWORD ${literal(getVar(lines, 'APP_DB_PASSWORD'))};
`;
  const result = docker(['exec', '-T', 'postgres', 'psql', '-q', '-U', DB_OWNER, '-d', 'postgres', '-f', '-'], sql);
  if (result.status !== 0) {
    process.stderr.write(result.stderr);
    log('nie ustawiono haseł ról bazy');
    process.exit(1);
  }
  log(`hasła ról ${DB_OWNER} i ${APP_ROLE} zgodne z .env`);
} else {
  log('baza nie działa: hasła ról ustawi pnpm infra:up albo następne pnpm infra:secrets');
}
