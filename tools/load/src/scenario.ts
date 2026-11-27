/** Wspólne typy scenariuszy i pomocnicze odczyty z API (ADR 0077). */
import type { FleetMapScooter, ListResponse, RentalView, ScooterListItem } from '@hulajnogi/shared';
import type { LoadAccounts } from './accounts.js';
import { api, type ApiSocket } from './http.js';
import type { ProcessSeries } from './procs.js';
import type { Check } from './results.js';

export interface ScenarioContext {
  accounts: LoadAccounts;
  run: number;
  options: Record<string, string | boolean | undefined>;
}

export interface ScenarioOutput {
  params: Record<string, unknown>;
  metrics: Record<string, unknown>;
  checks: Check[];
}

export interface Scenario {
  name: string;
  title: string;
  run(ctx: ScenarioContext): Promise<ScenarioOutput>;
  /** Oceny z zajętości procesów (np. pamięć API w Q5). */
  processChecks?(series: ProcessSeries[]): Check[];
}

export const check = (name: string, value: Check['value'], target: string, passed: boolean): Check => ({
  name,
  value,
  target,
  passed,
});

/** Dostępne hulajnogi z łącznością (lista panelu), bez hulajnogi pomiarowej Q7. */
export async function availableScooters(staffToken: string, accounts: LoadAccounts, limit = 100) {
  const res = await api<ListResponse<ScooterListItem>>(
    `/admin/scooters?fleetStatus=AVAILABLE&online=true&sort=number&pageSize=${limit}`,
    { token: staffToken },
  );
  if (res.status !== 200) throw new Error(`Lista hulajnóg: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.items.filter((s) => s.number !== accounts.probe.number);
}

/** Czeka na `rental.updated` spełniające warunek; odrzuca po limicie. */
export function waitForRental(
  socket: ApiSocket,
  predicate: (rental: RentalView) => boolean,
  timeoutMs: number,
): Promise<RentalView> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('rental.updated', listener);
      reject(new Error(`Brak rental.updated w ${timeoutMs} ms`));
    }, timeoutMs);
    const listener = (rental: RentalView) => {
      if (!predicate(rental)) return;
      clearTimeout(timer);
      socket.off('rental.updated', listener);
      resolve(rental);
    };
    socket.on('rental.updated', listener);
  });
}

/** Zdalne zakończenie przez operatora (sprzątanie po Q3 i Q8): działa w każdej strefie. */
export async function remoteEnd(staffToken: string, rentalId: string): Promise<number> {
  const res = await api(`/admin/rentals/${rentalId}/end`, {
    token: staffToken,
    method: 'POST',
    json: { reason: 'OTHER', note: 'tools/load', collectTowingFee: false },
  });
  return res.status;
}

export type { FleetMapScooter };
