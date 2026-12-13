/**
 * Konta i pliki brokera MQTT bez zależności (ADR 0078): hasło z `MQTT_SECRET` jak w `@hulajnogi/shared/mqtt-auth`
 * (zgodność sprawdza test w `packages/shared`), wiersz pliku haseł w formacie Mosquitto `$7$` (PBKDF2-SHA512,
 * 1000 iteracji, sól 12 bajtów) i plik ACL.
 */
import { createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';

export const FIXED_ACCOUNTS = ['backend', 'simulator', 'observer'];

export function mqttPassword(secret, username) {
  if (secret.length < 32) throw new Error('MQTT_SECRET musi mieć co najmniej 32 znaki');
  return createHmac('sha256', secret).update(`mqtt:${username}`).digest('base64url');
}

export const scooterUsername = (number) => String(number).padStart(4, '0');

/** Wiersz `nazwa:$7$1000$sól$skrót` pliku haseł Mosquitto 2. */
export function passwdLine(username, password) {
  const iterations = 1000;
  const salt = randomBytes(12);
  const hash = pbkdf2Sync(password, salt, iterations, 64, 'sha512');
  return `${username}:$7$${iterations}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

/**
 * ACL: backend czyta i pisze tematy floty i symulatora, symulator tylko swoje, obserwator (narzędzia pomiarowe)
 * tylko czyta. Wzorce `%u` dają hulajnodze zapis telemetrii, stanu i potwierdzeń oraz odczyt komend pod własnym
 * numerem; publikacja pod cudzym numerem jest odrzucana bez komunikatu.
 */
export const ACL = `# Wygenerowane przez pnpm infra:mqtt-users (ADR 0078); nie edytować.
user backend
topic readwrite scooters/#
topic readwrite simulator/#

user simulator
topic readwrite simulator/#

user observer
topic read scooters/#
topic read simulator/status
topic read simulator/control/result

pattern write scooters/%u/telemetry
pattern write scooters/%u/status
pattern write scooters/%u/ack
pattern read scooters/%u/cmd
`;
