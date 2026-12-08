import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { OllamaModule } from '../ollama/ollama.module';
import { SessionModule } from '../session/session.module';
import { TelegramModule } from '../telegram/telegram.module';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  imports: [OllamaModule, KnowledgeModule, SessionModule, TelegramModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
