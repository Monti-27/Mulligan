import { Controller, Get, Inject } from '@nestjs/common';
import { ApiRoutes, HealthResponse } from '@mulligan/schemas';
import { HealthService } from './health.service.js';

@Controller()
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  /** Always 200; `status: 'degraded'` and the failing checks say what is wrong. */
  @Get(ApiRoutes.health.path)
  async get() {
    return HealthResponse.parse(await this.health.check());
  }
}
