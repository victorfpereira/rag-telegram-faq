import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { RagService } from './rag.service';

/**
 * Pipeline RAG (ingestão no passo 2 via KnowledgeModule; retrieve no passo 3).
 */
@Module({
  imports: [KnowledgeModule],
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
