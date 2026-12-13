import { readFileSync } from 'node:fs';
import { connect as tcpConnect } from 'node:net';
import { join } from 'node:path';
import { MQTT_ACCOUNTS, mqttPassword } from '@hulajnogi/shared/mqtt-auth';
import mqtt, { type MqttClient } from 'mqtt';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * Test integracyjny brokera z kontami i ACL (ADR 0078): uruchamia się tylko przy działającym Mosquitto
 * (`pnpm infra:up`), z `MQTT_SECRET` w `.env` i plikami z `pnpm infra:mqtt-users`; CI go pomija, jak test Gotenberga.
 *
 * Test nie łączy się kontami `backend` ani `simulator`: identyfikator klienta to nazwa konta, więc wyparłby
 * działające API albo symulator. Słucha kontem `observer` i używa dwóch hulajnóg o najwyższych numerach z pliku
 * haseł (poza flotą symulatora), z sesją czystą i treścią spoza kontraktu, którą API odrzuca.
 */
const url = process.env.MQTT_URL || 'mqtt://localhost:1883';
const secret = process.env.MQTT_SECRET ?? '';
const passwdPath = join(import.meta.dirname, '..', '..', '..', 'infra', '.generated', 'mosquitto', 'passwd');

function brokerListening(): Promise<boolean> {
  const { hostname, port } = new URL(url);
  return new Promise<boolean>((resolve) => {
    const socket = tcpConnect({ host: hostname, port: Number(port || 1883), timeout: 1000 });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.once('timeout', () => done(false));
  });
}

function scooterAccounts(): string[] {
  try {
    return readFileSync(passwdPath, 'utf8')
      .split('\n')
      .map((line) => line.split(':')[0]!)
      .filter((name) => /^\d{4}$/.test(name))
      .sort()
      .slice(-2);
  } catch {
    return [];
  }
}

const accounts = scooterAccounts();
const available = secret.length >= 32 && accounts.length === 2 && (await brokerListening());

const clients: MqttClient[] = [];
const open = async (username: string, password?: string) => {
  const client = await mqtt.connectAsync(url, {
    username,
    password,
    clientId: username,
    clean: true,
    reconnectPeriod: 0,
    connectTimeout: 3000,
  });
  clients.push(client);
  return client;
};
const as = (username: string) => open(username, mqttPassword(secret, username));
/** Wiadomości z tematów `topics`, które dotarły do `client` w ciągu `ms` po `action`. */
async function receivedAfter(client: MqttClient, topics: string[], action: () => Promise<unknown>, ms = 700) {
  const got: string[] = [];
  const onMessage = (topic: string) => got.push(topic);
  client.on('message', onMessage);
  await client.subscribeAsync(topics, { qos: 1 });
  await action();
  await new Promise((r) => setTimeout(r, ms));
  client.off('message', onMessage);
  await client.unsubscribeAsync(topics);
  return got;
}
// Treść spoza kontraktu MQTT: działające API pominie ją z ostrzeżeniem.
const payload = JSON.stringify({ test: 'mqtt-acl' });

describe.skipIf(!available)('broker MQTT z kontami i ACL (ADR 0078)', () => {
  const [a, b] = accounts as [string, string];

  afterAll(async () => {
    await Promise.all(clients.map((c) => c.endAsync(true).catch(() => undefined)));
  });

  it('odrzuca połączenie anonimowe i błędne hasło', async () => {
    await expect(open('anonim-test')).rejects.toThrow(/Not authorized|Bad User Name or Password/i);
    await expect(open(a, 'zle-haslo')).rejects.toThrow(/Not authorized|Bad User Name or Password/i);
    await expect(open(a, mqttPassword(secret, b))).rejects.toThrow(/Not authorized|Bad User Name or Password/i);
  });

  it('hulajnoga publikuje tylko pod własnym numerem, a obserwator to widzi', async () => {
    const observer = await as(MQTT_ACCOUNTS.observer);
    const scooter = await as(a);
    const got = await receivedAfter(observer, [`scooters/${a}/telemetry`, `scooters/${b}/telemetry`], async () => {
      await scooter.publishAsync(`scooters/${a}/telemetry`, payload, { qos: 1 });
      await scooter.publishAsync(`scooters/${b}/telemetry`, payload, { qos: 1 });
      await scooter.publishAsync(`scooters/${b}/ack`, payload, { qos: 1 });
    });
    expect(got).toEqual([`scooters/${a}/telemetry`]);
  });

  it('hulajnoga nie czyta telemetrii innej hulajnogi', async () => {
    const reader = await as(a);
    const other = await as(b);
    const got = await receivedAfter(reader, [`scooters/${b}/telemetry`, 'scooters/+/status'], () =>
      Promise.all([
        other.publishAsync(`scooters/${b}/telemetry`, payload, { qos: 1 }),
        other.publishAsync(`scooters/${b}/status`, payload, { qos: 1 }),
      ]),
    );
    expect(got).toEqual([]);
  });

  it('komendy hulajnogi publikuje tylko backend: obserwator i inna hulajnoga nie mogą', async () => {
    const target = await as(a);
    const observer = await as(MQTT_ACCOUNTS.observer);
    const other = await as(b);
    const got = await receivedAfter(target, [`scooters/${a}/cmd`], async () => {
      await observer.publishAsync(`scooters/${a}/cmd`, payload, { qos: 1 });
      await other.publishAsync(`scooters/${a}/cmd`, payload, { qos: 1 });
    });
    expect(got).toEqual([]);
  });

  it('hulajnoga i obserwator nie publikują poleceń symulatora', async () => {
    const observer = await as(MQTT_ACCOUNTS.observer);
    const scooter = await as(a);
    const got = await receivedAfter(observer, ['simulator/control/result'], async () => {
      await scooter.publishAsync('simulator/control/result', payload, { qos: 1 });
      await observer.publishAsync('simulator/control/result', payload, { qos: 1 });
    });
    expect(got).toEqual([]);
  });
});
