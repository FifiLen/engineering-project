import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { loadConfig } from './config.js';

describe('konfiguracja symulatora', () => {
  it('ma wartości domyślne dla środowiska deweloperskiego', () => {
    expect(loadConfig({})).toMatchObject({
      MQTT_URL: 'mqtt://localhost:1883',
      OSRM_URL: 'http://localhost:5000',
      SIM_API_URL: 'http://localhost:3001',
      SIM_FLEET_SIZE: 40,
      SIM_TELEMETRY_INTERVAL_MS: 5000,
      SIM_RIDES_PER_HOUR: 0,
    });
    expect(loadConfig({}).SIM_PLACES_FILE).toMatch(/packages\/db\/seed\/rybnik-places\.json$/);
    expect(loadConfig({}).SIM_CONTROL_FILE).toMatch(/apps\/simulator\/\.state\/control\.json$/);
  });

  it('ścieżki względne liczy od katalogu głównego repozytorium, niezależnie od katalogu procesu', () => {
    const repoRoot = join(import.meta.dirname, '..', '..', '..');
    const config = loadConfig({
      SIM_STATE_FILE: 'apps/simulator/.state/fleet-demo.json',
      SIM_CONTROL_FILE: '/tmp/control-demo.json',
    });
    expect(config.SIM_STATE_FILE).toBe(join(repoRoot, 'apps', 'simulator', '.state', 'fleet-demo.json'));
    expect(config.SIM_CONTROL_FILE).toBe('/tmp/control-demo.json');
  });

  it('przejazdy pokazowe można włączyć zmienną (ADR 0039)', () => {
    expect(loadConfig({ SIM_RIDES_PER_HOUR: '30' }).SIM_RIDES_PER_HOUR).toBe(30);
  });

  it('odrzuca zbyt krótki odstęp telemetrii', () => {
    expect(() => loadConfig({ SIM_TELEMETRY_INTERVAL_MS: '100' })).toThrow(/SIM_TELEMETRY_INTERVAL_MS/);
  });
});
