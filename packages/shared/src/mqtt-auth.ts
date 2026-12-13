/**
 * Konta brokera MQTT (ADR 0078). Osobny punkt wejścia `@hulajnogi/shared/mqtt-auth`, bo używa `node:crypto`,
 * a indeks pakietu trafia też do panelu i aplikacji. Tę samą formułę ma bez zależności
 * `infra/scripts/lib/mqtt-auth.mjs` (generator plików brokera); zgodność sprawdza `mqtt-auth.test.ts`.
 */
import { createHmac } from 'node:crypto';
import { scooterTopicId } from './mqtt.js';

/** Konta stałe; hulajnoga loguje się numerem z tematu (`0142`), a identyfikator klienta to nazwa konta. */
export const MQTT_ACCOUNTS = { backend: 'backend', simulator: 'simulator', observer: 'observer' } as const;

/** Sekret wspólny dla haseł kont: co najmniej 32 znaki. */
export const MQTT_SECRET_MIN_LENGTH = 32;

/**
 * Hasło konta wyliczane z `MQTT_SECRET`, więc lista haseł nigdzie nie jest przechowywana. Wspólny sekret to
 * uproszczenie projektu; docelowo urządzenie ma własny sekret albo certyfikat (ADR 0078, opcja 4).
 */
export function mqttPassword(secret: string, username: string): string {
  if (secret.length < MQTT_SECRET_MIN_LENGTH) {
    throw new Error(`MQTT_SECRET musi mieć co najmniej ${MQTT_SECRET_MIN_LENGTH} znaki`);
  }
  return createHmac('sha256', secret).update(`mqtt:${username}`).digest('base64url');
}

/** Nazwa konta hulajnogi: numer w formacie tematu. */
export const mqttScooterUsername = (number: number): string => scooterTopicId(number);

/** Adres brokera bez poświadczeń do logu (ADR 0078, S14). */
export function redactMqttUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.username = '';
    parsed.password = '';
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return '(nieprawidłowy adres brokera)';
  }
}
