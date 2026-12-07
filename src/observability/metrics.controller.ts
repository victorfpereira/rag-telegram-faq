import { Controller, Get } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import type { MetricsSnapshot } from './metrics.types';

@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  getMetrics(): MetricsSnapshot {
    return this.metrics.snapshot();
  }
}
