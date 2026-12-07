import { Module } from '@nestjs/common';
import { OllamaModule } from '../ollama/ollama.module';
import { KnowledgeIngestionService } from './knowledge.ingestion.service';

/**
 * Ingestão da base `knowledge/*.md` (chunking + embeddings + índice local).
 */
@Module({
  imports: [OllamaModule],
  providers: [KnowledgeIngestionService],
  exports: [KnowledgeIngestionService],
})
export class KnowledgeModule {}
