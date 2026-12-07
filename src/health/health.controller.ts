import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';
import type { HealthStatus, ReadinessStatus } from './health.types';

@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('health')
  getHealth(): HealthStatus {
    return this.healthService.getStatus();
  }

  @Get('ready')
  getReady(): Promise<ReadinessStatus> {
    return this.healthService.getReadiness();
  }
}
