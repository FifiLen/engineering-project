/**
 * Q7 (odporność): po jakim czasie panel (`fleet.updates`) widzi hulajnogę pomiarową jako offline. Dwa warianty:
 * zamknięcie gniazda bez DISCONNECT (Last Will od razu) i zatrzymanie procesu `SIGSTOP` (gniazdo otwarte,
 * broker czeka 1,5 × keepalive). Keepalive w parametrze `--keepalive` (domyślnie 15 s jak w symulatorze od ADR 0078; wynik sprzed zmiany: 60 s).
 * Zaliczony, gdy oba warianty są poniżej 30 s.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { staffToken } from '../accounts.js';
import { connectSocket, type ApiSocket } from '../http.js';
import { check, type Scenario } from '../scenario.js';
import { sleep } from '../stats.js';

const TARGET_MS = 30_000;
const LIMIT_MS = 150_000;

function startProbe(number: number, keepalive: number): Promise<ChildProcess> {
  const child = fork(join(import.meta.dirname, '..', 'probe.ts'), [], {
    execArgv: ['--import', 'tsx'],
    env: { ...process.env, PROBE_NUMBER: String(number), PROBE_KEEPALIVE_S: String(keepalive) },
  });
  return new Promise((resolve, reject) => {
    child.once('message', (m: { ready?: boolean; error?: string }) =>
      m.ready ? resolve(child) : reject(new Error(m.error)),
    );
    child.once('exit', (code) => reject(new Error(`Proces pomiarowy zakończył się kodem ${code}`)));
  });
}

function waitOnline(socket: ApiSocket, number: number, online: boolean, timeoutMs: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('fleet.updates', listener);
      reject(new Error(`Brak online=${online} w ${timeoutMs / 1000} s`));
    }, timeoutMs);
    const listener = (items: { number: number; online: boolean }[]) => {
      if (!items.some((i) => i.number === number && i.online === online)) return;
      clearTimeout(timer);
      socket.off('fleet.updates', listener);
      resolve(Date.now());
    };
    socket.on('fleet.updates', listener);
  });
}

export const q7: Scenario = {
  name: 'q7',
  title: 'Q7 wykrycie utraty łączności',
  async run({ accounts, options }) {
    const keepalive = Number(options.keepalive ?? 15);
    const number = accounts.probe.number;
    const socket = await connectSocket(staffToken(accounts)());
    await new Promise((resolve) => socket.emit('fleet.subscribe', resolve));
    const results: Record<string, number | string> = {};
    try {
      for (const variant of ['close', 'stall'] as const) {
        const onlineAgain = waitOnline(socket, number, true, 30_000);
        const child = await startProbe(number, keepalive);
        await onlineAgain.catch(() => undefined);
        await sleep(keepalive * 1000 + 2000); // co najmniej jeden PINGREQ przed awarią
        const offline = waitOnline(socket, number, false, LIMIT_MS);
        const from = Date.now();
        if (variant === 'close') child.send({ command: 'close' });
        else child.kill('SIGSTOP');
        try {
          results[variant] = (await offline) - from;
        } catch (e) {
          results[variant] = (e as Error).message;
        }
        if (variant === 'stall') child.kill('SIGCONT');
        child.kill('SIGKILL');
        await sleep(2000);
      }
    } finally {
      socket.disconnect();
    }
    const ok = (v: number | string | undefined) => typeof v === 'number' && v < TARGET_MS;
    return {
      params: { keepaliveS: keepalive, limitS: LIMIT_MS / 1000 },
      metrics: { closeMs: results.close, stallMs: results.stall },
      checks: [
        check('zamknięte gniazdo → offline [ms]', results.close ?? 'brak', `< ${TARGET_MS}`, ok(results.close)),
        check('zerwanie sieci (SIGSTOP) → offline [ms]', results.stall ?? 'brak', `< ${TARGET_MS}`, ok(results.stall)),
      ],
    };
  },
};
