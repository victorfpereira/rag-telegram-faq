import { Global, Module } from '@nestjs/common';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

/**
 * Observabilidade leve: métricas in-memory + endpoint GET /metrics.
 * Logger estruturado é ligado em main.ts (fora do DI Nest).
 */
@Global()
@Module({
  controllers: [MetricsController],
  providers: [MetricsService],
  exports: [MetricsService],
})
export class ObservabilityModule {}
