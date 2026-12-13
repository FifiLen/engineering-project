import { checkDatabaseHealth, type Database } from '@hulajnogi/db';
import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DB } from '../database/database.module.js';
import { DOCUMENT_RENDERER, type DocumentEngine } from '../documents/renderers.js';
import { MqttService } from '../mqtt/mqtt.service.js';

/** Co ile sprawdzamy bazę dla publicznego `GET /health` (ADR 0079). */
export const HEALTH_CHECK_MS = 30_000;

export type PublicHealth = { status: 'ok' | 'unavailable' };

export interface HealthDetails {
  status: 'ok' | 'unavailable';
  database: 'ok' | 'down';
  postgis: string | null;
  /** Stan silnika dokumentów nie zmienia stanu API (ADR 0066). */
  documents: 'up' | 'down';
  broker: 'up' | 'down' | 'disabled';
  checkedAt: string;
  time: string;
}

/**
 * Stan API (ADR 0079, S6 i S18). Publiczny `GET /health` odpowiada z pamięci: baza jest sprawdzana co 30 s, a nie
 * przy każdym żądaniu, i odpowiedź nie zdradza wersji oprogramowania. Szczegóły dostaje operator z `GET /admin/health`.
 */
@Injectable()
export class HealthService implements OnModuleInit, OnModuleDestroy {
  private last: { status: PublicHealth['status']; checkedAt: Date } = { status: 'unavailable', checkedAt: new Date(0) };
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(DOCUMENT_RENDERER) private readonly renderer: DocumentEngine,
    private readonly mqtt: MqttService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.refresh();
    this.timer = setInterval(() => void this.refresh(), HEALTH_CHECK_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  current(): PublicHealth {
    return { status: this.last.status };
  }

  /** Pełne sprawdzenie na żądanie operatora; odświeża też stan publiczny. */
  async details(): Promise<HealthDetails> {
    const [database, documents] = await Promise.all([this.database(), this.renderer.health()]);
    this.last = { status: database ? 'ok' : 'unavailable', checkedAt: new Date() };
    return {
      status: this.last.status,
      database: database ? 'ok' : 'down',
      postgis: database?.postgis ?? null,
      documents,
      broker: this.mqtt.brokerState(),
      checkedAt: this.last.checkedAt.toISOString(),
      time: new Date().toISOString(),
    };
  }

  private async refresh(): Promise<void> {
    const database = await this.database();
    this.last = { status: database ? 'ok' : 'unavailable', checkedAt: new Date() };
  }

  private async database(): Promise<{ postgis: string } | null> {
    try {
      return await checkDatabaseHealth(this.db);
    } catch {
      return null;
    }
  }
}
