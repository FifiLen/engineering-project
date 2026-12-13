#!/usr/bin/env node
/**
 * Pliki haseł i ACL brokera (ADR 0078): `pnpm infra:mqtt-users [--fleet <liczba>]` (woła je też `pnpm infra:up`).
 *
 * Konta: `backend`, `simulator`, `observer` i jedno na każdą hulajnogę, z numerem w formacie tematu (`0142`).
 * Numery: wszystkie hulajnogi z baz klastra z kontenera `postgres` (deweloperska, historii, pomiarowa) oraz
 * od 1 do `SIM_FLEET_SIZE` (albo `--fleet`), więc symulator połączy się także przed pierwszym seedem.
 * Hasła liczy z `MQTT_SECRET` (`.env`) tą samą formułą co API i symulator; pliki trafiają do
 * `infra/.generated/mosquitto/` (poza repozytorium). Działający broker dostaje SIGHUP i przeładowuje pliki.
 *
 * Nowa hulajnoga dodana w panelu łączy się z brokerem po ponownym uruchomieniu tego polecenia.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ACL, FIXED_ACCOUNTS, mqttPassword, passwdLine, scooterUsername } from './lib/mqtt-auth.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const envPath = join(root, '.env');
const outDir = join(root, 'infra', '.generated', 'mosquitto');
const compose = ['compose', '--env-file', envPath, '-f', join(root, 'infra', 'docker-compose.yml')];

function log(message) {
  process.stdout.write(`[infra:mqtt-users] ${message}\n`);
}

function envVar(key) {
  if (process.env[key]) return process.env[key];
  if (!existsSync(envPath)) return undefined;
  const line = readFileSync(envPath, 'utf8')
    .split('\n')
    .find((l) => l.startsWith(`${key}=`));
  return line?.slice(key.length + 1).trim() || undefined;
}

function docker(args) {
  return spawnSync('docker', [...compose, ...args], { encoding: 'utf8', cwd: root });
}

function psql(database, sql) {
  const result = docker(['exec', '-T', 'postgres', 'psql', '-U', 'hulajnogi', '-d', database, '-Atqc', sql]);
  return result.status === 0 ? result.stdout.split('\n').filter(Boolean) : null;
}

/** Numery hulajnóg ze wszystkich baz klastra, które mają tabelę `scooters`; bez działającej bazy pusta lista. */
function fleetNumbers() {
  const running = docker(['ps', '--status', 'running', '-q', 'postgres']);
  if (running.status !== 0 || running.stdout.trim() === '') return { numbers: [], databases: [] };
  // Bez tymczasowych baz testów (przyrostek z ośmiu znaków szesnastkowych), które zostają po przerwanym przebiegu.
  const databases =
    psql(
      'postgres',
      "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname !~ '_[0-9a-f]{8}$' ORDER BY 1",
    ) ?? [];
  const numbers = [];
  const used = [];
  for (const database of databases) {
    const rows = psql(database, "SELECT number FROM scooters WHERE to_regclass('public.scooters') IS NOT NULL");
    if (!rows || rows.length === 0) continue;
    used.push(database);
    numbers.push(...rows.map(Number));
  }
  return { numbers, databases: used };
}

const { values } = parseArgs({ options: { fleet: { type: 'string' } } });
const secret = envVar('MQTT_SECRET');
if (!secret) {
  console.error('Brak MQTT_SECRET w .env: uruchom pnpm infra:secrets.');
  process.exit(1);
}
const simulatorFleet = Number(values.fleet ?? envVar('SIM_FLEET_SIZE') ?? 40);
if (!Number.isInteger(simulatorFleet) || simulatorFleet < 0 || simulatorFleet > 9999) {
  console.error('Liczba hulajnóg symulatora musi być liczbą całkowitą 0–9999.');
  process.exit(1);
}

const { numbers, databases } = fleetNumbers();
const scooters = new Set(numbers.filter((n) => Number.isInteger(n) && n >= 1 && n <= 9999));
for (let n = 1; n <= simulatorFleet; n++) scooters.add(n);
const usernames = [...FIXED_ACCOUNTS, ...[...scooters].sort((a, b) => a - b).map(scooterUsername)];

mkdirSync(outDir, { recursive: true });
// Zapis przez plik tymczasowy: broker przeładowany w trakcie zapisu nie zobaczy połowy pliku.
const write = (name, content) => {
  const path = join(outDir, name);
  // Tylko dla właściciela; kontener brokera kopiuje plik dla użytkownika `mosquitto` (infra/docker-compose.yml).
  writeFileSync(`${path}.tmp`, content, { mode: 0o600 });
  renameSync(`${path}.tmp`, path);
};
write('passwd', `${usernames.map((u) => passwdLine(u, mqttPassword(secret, u))).join('\n')}\n`);
write('acl', ACL);
log(
  `${usernames.length} kont: ${FIXED_ACCOUNTS.join(', ')} i ${scooters.size} hulajnóg ` +
    `(bazy: ${databases.length ? databases.join(', ') : 'brak działającej bazy'}; symulator: 1–${simulatorFleet})`,
);

const broker = docker(['ps', '--status', 'running', '-q', 'mosquitto']);
if (broker.status === 0 && broker.stdout.trim() !== '') {
  // Ta sama kopia co przy starcie kontenera, potem SIGHUP dla procesu brokera (PID 1).
  const reload = docker([
    'exec',
    '-T',
    'mosquitto',
    'sh',
    '-c',
    'install -o mosquitto -g mosquitto -m 0600 /mosquitto/generated/passwd /mosquitto/auth/passwd && ' +
      'install -o mosquitto -g mosquitto -m 0600 /mosquitto/generated/acl /mosquitto/auth/acl && kill -HUP 1',
  ]);
  log(reload.status === 0 ? 'broker przeładował pliki (SIGHUP)' : 'nie przeładowano brokera: uruchom pnpm infra:up');
}
