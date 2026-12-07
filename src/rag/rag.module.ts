import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { ObservabilityModule } from '../observability/observability.module';
import { OllamaModule } from '../ollama/ollama.module';
import { RagService } from './rag.service';

/**
 * Pipeline RAG (retrieve + prompt + chat Ollama + citação).
 */
@Module({
  imports: [KnowledgeModule, OllamaModule, ObservabilityModule],
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
