import { Controller, Get, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { Public, StaffAuth } from '../auth/decorators.js';
import { HealthService, type HealthDetails, type PublicHealth } from './health.service.js';

@ApiTags('system')
@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Stan API z ostatniego sprawdzenia bazy (co 30 s), bez wersji oprogramowania (ADR 0079)' })
  @ApiOkResponse({ description: '`{ status: "ok" }`' })
  @ApiServiceUnavailableResponse({ description: '`{ status: "unavailable" }`: baza nie odpowiadała' })
  check(@Res({ passthrough: true }) reply: FastifyReply): PublicHealth {
    const health = this.health.current();
    if (health.status !== 'ok') reply.status(503);
    return health;
  }

  @StaffAuth()
  @Get('admin/health')
  @ApiOperation({
    summary: 'Stan bazy, PostGIS, silnika dokumentów i brokera MQTT sprawdzony teraz (operator, ADR 0079)',
  })
  details(): Promise<HealthDetails> {
    return this.health.details();
  }
}
