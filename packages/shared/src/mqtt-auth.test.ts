import { describe, expect, it } from 'vitest';
// Generator plików brokera nie ma zależności, więc ma własną kopię formuły; obie muszą dawać to samo hasło.
import * as infra from '../../../infra/scripts/lib/mqtt-auth.mjs';
import { mqttPassword, mqttScooterUsername, redactMqttUrl } from './mqtt-auth.js';

const secret = 'sekret-testowy-'.padEnd(40, 'x');

describe('konta brokera MQTT (ADR 0078)', () => {
  it('hasło to base64url(HMAC-SHA256(sekret, "mqtt:" + nazwa)), zgodne z generatorem plików', () => {
    const password = mqttPassword(secret, '0142');
    expect(password).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(password).not.toBe(mqttPassword(secret, '0143'));
    for (const name of ['backend', 'simulator', 'observer', '0001', '0500']) {
      expect(infra.mqttPassword(secret, name)).toBe(mqttPassword(secret, name));
    }
    expect(mqttScooterUsername(142)).toBe(infra.scooterUsername(142));
  });

  it('odrzuca za krótki sekret', () => {
    expect(() => mqttPassword('krotki', 'backend')).toThrow(/32/);
  });

  it('adres brokera do logu jest bez poświadczeń', () => {
    expect(redactMqttUrl('mqtt://backend:tajne@localhost:1883')).toBe('mqtt://localhost:1883');
    expect(redactMqttUrl('nie adres')).toBe('(nieprawidłowy adres brokera)');
  });
});
