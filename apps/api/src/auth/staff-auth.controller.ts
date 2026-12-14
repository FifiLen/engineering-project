import {
  invitationAcceptSchema,
  invitationInspectSchema,
  STAFF_REFRESH_COOKIE,
  staffLoginSchema,
  staffReauthSchema,
  totpVerifySchema,
  type InvitationAccept,
  type InvitationInspect,
  type StaffLogin,
  type StaffReauth,
  type StaffSession,
  type TotpVerify,
} from '@hulajnogi/shared';
import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ensurePanelOrigin } from '../common/http-security.js';
import { ZodPipe } from '../common/zod-query.js';
import { CONFIG, type AppConfig } from '../config.js';
import { CurrentStaff, Public, StaffAuth, type StaffPrincipal } from './decorators.js';
import { StaffAuthService, type StaffSessionWithRefresh } from './staff-auth.service.js';

const COOKIE_PATH = '/admin/auth';

/** Logowanie operatora do panelu (ADR 0019, ADR 0035). */
@ApiTags('panel: logowanie')
@Controller('admin/auth')
export class StaffAuthController {
  constructor(
    private readonly auth: StaffAuthService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hasło: zwraca token drugiego kroku (kod TOTP albo konfiguracja TOTP)' })
  login(@Body(new ZodPipe(staffLoginSchema)) body: StaffLogin, @Req() request: FastifyRequest) {
    return this.auth.login(body.email, body.password, body.remember, request.ip);
  }

  @Public()
  @Post('totp')
  @HttpCode(200)
  @ApiOperation({ summary: 'Kod TOTP: otwiera sesję; token odświeżający w ciasteczku httpOnly' })
  async totp(
    @Body(new ZodPipe(totpVerifySchema)) body: TotpVerify,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StaffSession> {
    return this.withCookie(reply, await this.auth.verifyTotp(body.mfaToken, body.code, userAgent(request), request.ip));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Nowy token dostępowy z ciasteczka sesji (rotacja tokenu odświeżającego); `Origin` z listy CORS_ORIGINS',
  })
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StaffSession> {
    // Przed odczytem ciasteczka: żądanie z obcego pochodzenia nie odświeży ani nie usunie sesji (ADR 0079, S17).
    ensurePanelOrigin(request.headers.origin, this.config.CORS_ORIGINS);
    try {
      return this.withCookie(
        reply,
        await this.auth.refresh(request.cookies[STAFF_REFRESH_COOKIE], userAgent(request), request.ip),
      );
    } catch (error) {
      // Nieważne ciasteczko: usuwamy je, żeby panel wrócił do logowania zamiast ponawiać odświeżanie.
      reply.clearCookie(STAFF_REFRESH_COOKIE, { path: COOKIE_PATH });
      throw error;
    }
  }

  // Publiczny, bo po wygaśnięciu sesji token dostępu i ciasteczko już nie działają; tożsamość potwierdzają hasło
  // i kod TOTP jak przy logowaniu (ten sam limit żądań i blokada po 5 próbach).
  @Public()
  @Post('reauth')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Przedłużenie sesji z okna w panelu: hasło i kod TOTP w jednym żądaniu; nowa sesja w ciasteczku, stara zamknięta; `Origin` z listy CORS_ORIGINS',
  })
  async reauth(
    @Body(new ZodPipe(staffReauthSchema)) body: StaffReauth,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StaffSession> {
    ensurePanelOrigin(request.headers.origin, this.config.CORS_ORIGINS);
    return this.withCookie(
      reply,
      await this.auth.reauthenticate(
        body.email,
        body.password,
        body.code,
        body.remember,
        request.cookies[STAFF_REFRESH_COOKIE],
        userAgent(request),
        request.ip,
      ),
    );
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply): Promise<void> {
    ensurePanelOrigin(request.headers.origin, this.config.CORS_ORIGINS);
    await this.auth.logout(request.cookies[STAFF_REFRESH_COOKIE], request.ip);
    reply.clearCookie(STAFF_REFRESH_COOKIE, { path: COOKIE_PATH });
  }

  @StaffAuth()
  @Get('me')
  @ApiOperation({ summary: 'Zalogowany operator z rolami i uprawnieniami (panel ukrywa niedostępne pozycje)' })
  me(@CurrentStaff() staff: StaffPrincipal) {
    return this.auth.me(staff.staffId);
  }

  // Token zaproszenia w treści, nie w adresie (ADR 0086, S14): adres trafia do logów, historii i `Referer`.
  @Public()
  @Post('invitations/inspect')
  @HttpCode(200)
  @ApiOperation({ summary: 'Dane zaproszenia do ekranu aktywacji konta (token w treści żądania)' })
  invitation(@Body(new ZodPipe(invitationInspectSchema)) body: InvitationInspect) {
    return this.auth.invitation(body.token);
  }

  @Public()
  @Post('invitations/accept')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hasło z zaproszenia (token w treści); dalej konfiguracja TOTP z tokenem drugiego kroku' })
  acceptInvitation(@Body(new ZodPipe(invitationAcceptSchema)) body: InvitationAccept) {
    return this.auth.acceptInvitation(body.token, body.name, body.password);
  }

  private withCookie(reply: FastifyReply, session: StaffSessionWithRefresh): StaffSession {
    const { refreshToken, refreshExpiresAt } = session;
    reply.setCookie(STAFF_REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.config.NODE_ENV === 'production',
      path: COOKIE_PATH,
      expires: refreshExpiresAt,
    });
    // Jawna lista pól: token odświeżający i rodzina sesji zostają po stronie serwera.
    return {
      accessToken: session.accessToken,
      expiresInSeconds: session.expiresInSeconds,
      staff: session.staff,
      sessionExpiresAt: session.sessionExpiresAt,
      remembered: session.remembered,
    };
  }
}

function userAgent(request: FastifyRequest): string | null {
  return request.headers['user-agent']?.slice(0, 200) ?? null;
}
