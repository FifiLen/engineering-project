import { topics } from '@hulajnogi/shared';
import { mqttPassword, redactMqttUrl } from '@hulajnogi/shared/mqtt-auth';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import mqtt, { type MqttClient } from 'mqtt';
import { CONFIG, type AppConfig } from '../config.js';
import { safeMessage } from '../common/log-redaction.js';

export type MqttHandler = (topic: string, payload: Buffer) => void;

/**
 * Połączenie backendu z brokerem (ADR 0011). Backend subskrybuje telemetrię, status i potwierdzenia
 * całej floty i publikuje komendy; moduły rejestrują obsługę swoich tematów.
 */
@Injectable()
export class MqttService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MqttService.name);
  private client: MqttClient | null = null;
  private readonly handlers: MqttHandler[] = [];
  /** Tematy spoza kontraktu urządzeń zgłoszone przez moduły (np. stan symulatora, ADR 0059). */
  private readonly extraTopics = new Set<string>();
  /** Publikacje przy wyłączonym MQTT (testy). */
  readonly published: Array<{ topic: string; payload: unknown }> = [];

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  /**
   * Połączenie dopiero po inicjalizacji wszystkich modułów: przy trwałej sesji broker od razu dosyła
   * zaległe wiadomości, więc obsługa tematów musi być już zarejestrowana.
   */
  onApplicationBootstrap(): void {
    if (!this.config.MQTT_ENABLED) return;
    const username = this.config.MQTT_USERNAME;
    const secret = this.config.MQTT_SECRET;
    // W produkcji brak sekretu zatrzymuje start (config.ts); w trybie deweloperskim broker odrzuci połączenie.
    if (!secret) this.logger.warn('Brak MQTT_SECRET: broker odrzuci połączenie (pnpm infra:secrets)');
    const url = redactMqttUrl(this.config.MQTT_URL);
    this.client = mqtt.connect(this.config.MQTT_URL, {
      // Konto i identyfikator `backend` (ADR 0078) z sesją trwałą: wiadomości QoS 1 z czasu restartu backendu
      // czekają w brokerze (ADR 0033).
      username,
      password: secret ? mqttPassword(secret, username) : undefined,
      clientId: username,
      clean: false,
      reconnectPeriod: 2000,
    });
    this.client.on('connect', () => {
      this.logger.log(`Połączono z brokerem ${url} jako ${username}`);
      this.client!.subscribe([topics.allTelemetry, topics.allStatus, topics.allAcks, ...this.extraTopics], { qos: 1 });
    });
    this.client.on('error', (error) => this.logger.warn(`MQTT: ${safeMessage(error)}`));
    this.client.on('message', (topic, payload) => this.dispatch(topic, payload));
  }

  /** Stan połączenia z brokerem dla `GET /admin/health` (ADR 0079). */
  brokerState(): 'up' | 'down' | 'disabled' {
    if (!this.config.MQTT_ENABLED) return 'disabled';
    return this.client?.connected ? 'up' : 'down';
  }

  /** Dodatkowa subskrypcja przy każdym połączeniu; moduły zgłaszają ją w `onModuleInit`, przed połączeniem. */
  subscribe(topic: string): void {
    this.extraTopics.add(topic);
  }

  onMessage(handler: MqttHandler): void {
    this.handlers.push(handler);
  }

  /** Wiadomość z brokera (albo z testu) trafia do wszystkich zarejestrowanych modułów. */
  dispatch(topic: string, payload: Buffer): void {
    for (const handler of this.handlers) {
      try {
        handler(topic, payload);
      } catch (error) {
        this.logger.error(`Błąd obsługi ${topic}: ${safeMessage(error)}`);
      }
    }
  }

  async publish(topic: string, payload: unknown): Promise<void> {
    if (!this.client) {
      this.published.push({ topic, payload });
      return;
    }
    await this.client.publishAsync(topic, JSON.stringify(payload), { qos: 1 });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client?.endAsync();
  }
}
