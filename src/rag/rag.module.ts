import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { OllamaModule } from '../ollama/ollama.module';
import { RagService } from './rag.service';

/**
 * Pipeline RAG (retrieve + prompt + chat Ollama + citação).
 */
@Module({
  imports: [KnowledgeModule, OllamaModule],
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
