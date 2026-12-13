import type { SessionEndReason } from '@hulajnogi/shared';
import { Injectable, Logger } from '@nestjs/common';
import { StaffPermissionsService } from './staff-permissions.service.js';
import { safeMessage } from '../common/log-redaction.js';

/**
 * Koniec sesji albo zmiana dostępu, o której trzeba powiadomić otwarte gniazda (ADR 0080):
 * - `staff`: wszystkie sesje operatora (wylogowanie wszędzie, dezaktywacja, zmiana ról, nowy e-mail);
 * - `staff-session`: jedna rodzina sesji operatora (wylogowanie, lista sesji, ponowne użycie tokenu);
 * - `customer` i `customer-session`: to samo dla klienta (blokada, unieważnienie sesji).
 */
export type SessionEnd =
  | { kind: 'staff'; staffId: string; reason: SessionEndReason }
  | { kind: 'staff-session'; familyId: string; reason: SessionEndReason }
  | { kind: 'customer'; userId: string; reason: SessionEndReason }
  | { kind: 'customer-session'; familyId: string; reason: SessionEndReason };

/**
 * Jedno miejsce, które usługi kont wołają po zatwierdzeniu transakcji: czyści pamięć dostępu operatora w tej instancji
 * i przekazuje zdarzenie odbiorcom (bramka Socket.IO rozłącza gniazda). Odbiorcy rejestrują się sami, więc moduł kont
 * nie zależy od modułu czasu rzeczywistego.
 */
@Injectable()
export class SessionRevocations {
  private readonly logger = new Logger(SessionRevocations.name);
  private readonly listeners = new Set<(event: SessionEnd) => void>();

  constructor(private readonly permissions: StaffPermissionsService) {}

  listen(listener: (event: SessionEnd) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ended(...events: SessionEnd[]): void {
    for (const event of events) {
      if (event.kind === 'staff') this.permissions.invalidate(event.staffId);
      if (event.kind === 'staff-session') this.permissions.invalidateFamily(event.familyId);
      for (const listener of this.listeners) {
        try {
          listener(event);
        } catch (error) {
          // Rozłączenie gniazd nie może cofnąć zatwierdzonej zmiany; gniazdo i tak rozłączy zegar tokenu.
          this.logger.error(`Nie rozłączono gniazd po końcu sesji: ${safeMessage(error)}`);
        }
      }
    }
  }
}
