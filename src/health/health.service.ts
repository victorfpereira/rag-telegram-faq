import { Injectable } from '@nestjs/common';
import type { HealthStatus } from './health.types';

@Injectable()
export class HealthService {
  getStatus(): HealthStatus {
    return {
      status: 'ok',
      service: 'rag-telegram-faq',
      timestamp: new Date().toISOString(),
    };
  }
}
