import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';
import { KnowledgeModule } from './knowledge/knowledge.module';
import { OllamaModule } from './ollama/ollama.module';
import { RagModule } from './rag/rag.module';
import { SessionModule } from './session/session.module';
import { TelegramModule } from './telegram/telegram.module';

@Module({
  imports: [
    HealthModule,
    TelegramModule,
    KnowledgeModule,
    RagModule,
    OllamaModule,
    SessionModule,
  ],
})
export class AppModule {}
