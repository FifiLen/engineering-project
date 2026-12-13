import { describe, expect, it } from 'vitest';
import { distanceM } from '../geo.js';
import { deviceTimeRejection, evaluateTelemetry, type TelemetryReading } from './telemetry.js';

const now = new Date('2026-11-16T12:00:00Z');
// Rynek w Rybniku i punkt ok. 70 m na wschód.
const rynek = { lat: 50.095541, lon: 18.542034 };
const east = { lat: 50.095541, lon: 18.543 };

const reading = (overrides: Partial<TelemetryReading> = {}): TelemetryReading => ({
  recordedAt: now,
  position: east,
  batteryPct: 70,
  speedKmh: 14,
  locked: false,
  buffered: false,
  ...overrides,
});

describe('odległość', () => {
  it('liczy metry między punktami w mieście', () => {
    expect(distanceM(rynek, east)).toBeGreaterThan(68);
    expect(distanceM(rynek, east)).toBeLessThan(70);
    expect(distanceM(rynek, rynek)).toBe(0);
  });
});

describe('przyjmowanie telemetrii', () => {
  const track = { lastSeenAt: new Date(now.getTime() - 15_000), position: rynek };

  it('nowszy odczyt zmienia stan bieżący i dolicza przebieg', () => {
    expect(evaluateTelemetry(track, reading(), now)).toEqual({
      accepted: true,
      updatesCurrentState: true,
      odometerIncrementM: 69,
    });
  });

  it('starszy odczyt z bufora trafia tylko do historii', () => {
    const old = reading({ recordedAt: new Date(now.getTime() - 60_000), buffered: true });
    expect(evaluateTelemetry(track, old, now)).toEqual({
      accepted: true,
      updatesCurrentState: false,
      odometerIncrementM: 0,
    });
  });

  it('odrzuca odczyt spoza okna czasu urządzenia: ponad 30 s w przyszłości albo ponad dobę wstecz (ADR 0078)', () => {
    const at = (offsetMs: number) => reading({ recordedAt: new Date(now.getTime() + offsetMs) });
    expect(evaluateTelemetry(track, at(30_001), now)).toEqual({ accepted: false, reason: 'FROM_FUTURE' });
    expect(evaluateTelemetry(track, at(30_000), now).accepted).toBe(true);
    const day = 24 * 60 * 60_000;
    expect(evaluateTelemetry(track, at(-day - 1), now)).toEqual({ accepted: false, reason: 'TOO_OLD' });
    expect(evaluateTelemetry(track, at(-day), now).accepted).toBe(true);
  });

  it('okno czasu urządzenia obowiązuje też potwierdzenia komend i odrzuca nieprawidłową datę', () => {
    expect(deviceTimeRejection(now, now)).toBeNull();
    expect(deviceTimeRejection(new Date(now.getTime() + 31_000), now)).toBe('FROM_FUTURE');
    expect(deviceTimeRejection(new Date('2026-01-01T00:00:00Z'), now)).toBe('TOO_OLD');
    expect(deviceTimeRejection(new Date('nie data'), now)).toBe('TOO_OLD');
  });

  it('skok pozycji szybszy niż jazda nie zwiększa przebiegu', () => {
    const jump = { lastSeenAt: new Date(now.getTime() - 1_000), position: rynek };
    expect(evaluateTelemetry(jump, reading(), now)).toMatchObject({ updatesCurrentState: true, odometerIncrementM: 0 });
  });

  it('szum GPS stojącej hulajnogi nie zwiększa przebiegu', () => {
    const nearby = reading({ position: { lat: rynek.lat + 0.00001, lon: rynek.lon } });
    expect(evaluateTelemetry(track, nearby, now)).toMatchObject({ odometerIncrementM: 0 });
  });

  it('pierwszy odczyt hulajnogi ustawia stan bez przebiegu', () => {
    expect(evaluateTelemetry({ lastSeenAt: null, position: null }, reading(), now)).toEqual({
      accepted: true,
      updatesCurrentState: true,
      odometerIncrementM: 0,
    });
  });
});
