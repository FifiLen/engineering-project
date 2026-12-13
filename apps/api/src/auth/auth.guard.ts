import { DomainError, sessionRevoked, unauthenticated } from '@hulajnogi/core';
import { type CanActivate, type ExecutionContext, Inject, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { routePattern } from '../common/log-redaction.js';
import { ACCESS_KEY, type Access, type AuthenticatedRequest } from './decorators.js';
import { JWT } from './auth.tokens.js';
import type { JwtCodec } from './crypto/jwt.js';
import { StaffPermissionsService } from './staff-permissions.service.js';

/** Token z nagłówka `Authorization: Bearer …`. */
export function bearerToken(headers: AuthenticatedRequest['headers']): string | null {
  const value = headers.authorization;
  const header = Array.isArray(value) ? value[0] : value;
  const match = header ? /^Bearer\s+(\S+)$/i.exec(header) : null;
  return match?.[1] ?? null;
}

/** Rodzaj tokenu przed weryfikacją (punkt dla klienta i operatora); podpis sprawdza potem `verify`. */
function tokenType(token: string): unknown {
  try {
    return (JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { typ?: unknown }).typ;
  } catch {
    return undefined;
  }
}

/**
 * Jeden strażnik dla całego API (ADR 0035): czyta deklarację dostępu z dekoratora, weryfikuje token, sesję
 * operatora (ADR 0080) i uprawnienia. Token klienta nie jest sprawdzany z sesją przy każdym żądaniu (pytanie 5
 * planu iteracji 9). Punkt HTTP bez deklaracji jest odrzucany, żeby brak `@RequirePermission` był błędem.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @Inject(JWT) private readonly jwt: JwtCodec,
    private readonly staffPermissions: StaffPermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Socket.IO uwierzytelnia bramka przy połączeniu.
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest & FastifyRequest>();
    try {
      return await this.check(context, request);
    } catch (error) {
      // Odmowy 401 i 403 do logu `warn` (ADR 0086, S15): trasa jako wzorzec, operator i uprawnienie, bez tokenu
      // i treści żądania. Zostają widoczne przy `LOG_LEVEL=warn`.
      if (error instanceof DomainError) {
        const why = error.details?.permission ?? error.details?.reason ?? '';
        const who = request.principal?.kind === 'staff' ? ` staff=${request.principal.staffId}` : '';
        this.logger.warn(`${error.code} ${request.method} ${routePattern(request)}${who} ${String(why)}`.trimEnd());
      }
      throw error;
    }
  }

  private async check(context: ExecutionContext, request: AuthenticatedRequest & FastifyRequest): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<Access | undefined>(ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!access) {
      this.logger.error(`Punkt bez deklaracji dostępu: ${routePattern(request)}`);
      throw new DomainError('PERMISSION_NOT_DECLARED');
    }
    if (access.kind === 'public') return true;

    const token = bearerToken(request.headers);
    if (!token) throw unauthenticated('TOKEN_MISSING');
    const now = new Date();

    if (access.kind === 'customer' || (access.kind === 'customerOrStaff' && tokenType(token) === 'customer')) {
      const claims = this.jwt.verify(token, 'customer', now);
      request.principal = { kind: 'customer', userId: claims.sub, sessionId: claims.sid! };
      return true;
    }

    const claims = this.jwt.verify(token, 'staff', now);
    // Sesja przed uprawnieniami (ADR 0080): token po wylogowaniu albo unieważnieniu nie działa do swojego końca.
    const [session, state] = await Promise.all([
      this.staffPermissions.session(claims.sub, claims.sid, now.getTime()),
      this.staffPermissions.get(claims.sub, now.getTime()),
    ]);
    // Operator znany przed sprawdzeniem uprawnień, więc wpis o odmowie 403 ma jego identyfikator.
    request.principal = { kind: 'staff', staffId: claims.sub, sessionId: claims.sid! };
    if (!session.active) throw sessionRevoked();
    if (!state.active) throw unauthenticated('STAFF_INACTIVE');
    for (const permission of access.kind === 'staff' ? access.permissions : []) state.permissions.require(permission);
    return true;
  }
}
