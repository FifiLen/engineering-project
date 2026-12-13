/**
 * Hulajnoga pomiarowa Q7 (ADR 0077), proces potomny `q7`: własne połączenie MQTT jak w symulatorze (sesja
 * trwała, Last Will `online: false` z retained), stan `online: true` i telemetria co 5 s. Keepalive z
 * `PROBE_KEEPALIVE_S` (domyślnie 15 s jak symulator, ADR 0078). Polecenie `close` z procesu nadrzędnego zamyka gniazdo bez
 * pakietu DISCONNECT (broker publikuje Last Will od razu); zerwanie sieci udaje `SIGSTOP` z zewnątrz.
 */
import { lastWillPayload, scooterTopicId, topics } from '@hulajnogi/shared';
import mqtt from 'mqtt';
import { mqttScooterOptions, mqttUrl } from './env.js';

const number = Number(process.env.PROBE_NUMBER);
const keepalive = Number(process.env.PROBE_KEEPALIVE_S ?? 15);
const id = scooterTopicId(number);
/** Rynek w Rybniku (środek strefy P-01 z danych startowych). */
const position = { lat: 50.09554, lon: 18.54203 };

const client = mqtt.connect(mqttUrl(), {
  ...mqttScooterOptions(id),
  clean: false,
  keepalive,
  reconnectPeriod: 0,
  will: { topic: topics.status(id), payload: Buffer.from(JSON.stringify(lastWillPayload)), qos: 1, retain: true },
});

const telemetry = () =>
  client.publish(
    topics.telemetry(id),
    JSON.stringify({ ts: new Date().toISOString(), ...position, bat: 80, v: 0, locked: true, buffered: false }),
    { qos: 0 },
  );

client.on('connect', () => {
  client.publish(
    topics.status(id),
    JSON.stringify({ online: true, firmware: 'load-probe', since: new Date().toISOString() }),
    {
      qos: 1,
      retain: true,
    },
  );
  telemetry();
  setInterval(telemetry, 5000);
  process.send?.({ ready: true });
});
client.on('error', (error) => process.send?.({ error: error.message }));

process.on('message', (message: { command?: string }) => {
  if (message.command === 'close') client.end(true);
});
