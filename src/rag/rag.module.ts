import { Module } from '@nestjs/common';
import { RagService } from './rag.service';

/**
 * Stub do pipeline RAG (ingestão + retrieve no passo 2/3).
 */
@Module({
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
