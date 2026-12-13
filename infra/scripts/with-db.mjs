#!/usr/bin/env node
/**
 * Uruchamia polecenie z `DATABASE_URL` wskazującym inną bazę tego samego klastra (ADR 0083): hasło zostaje w `.env`,
 * więc konfiguracje uruchomień i dokumentacja nie powtarzają adresu z poświadczeniami.
 *
 *   pnpm db:with hulajnogi_history node apps/api/dist/main.js
 *   pnpm db:with hulajnogi_load pnpm load:run q1
 *
 * Adres bazowy: `DATABASE_URL` z powłoki, a bez niej z `.env`. Bez zależności.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [database, command, ...args] = process.argv.slice(2);
if (!database || !command || !/^[a-z0-9_]+$/.test(database)) {
  process.stderr.write('Użycie: pnpm db:with <nazwa_bazy> <polecenie> [argumenty…]\n');
  process.exit(2);
}

const envPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.env');
let base = process.env.DATABASE_URL;
if (!base && existsSync(envPath)) {
  const line = readFileSync(envPath, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('DATABASE_URL='));
  base = line?.slice('DATABASE_URL='.length).trim();
}
if (!base) {
  process.stderr.write('Brak DATABASE_URL w powłoce i w .env (pnpm infra:secrets)\n');
  process.exit(2);
}

const url = new URL(base);
url.pathname = `/${database}`;
const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url.toString() } });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code, signal) => (signal ? process.kill(process.pid, signal) : process.exit(code ?? 1)));
