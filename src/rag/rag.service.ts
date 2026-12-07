import { Injectable, Logger } from '@nestjs/common';
import { KnowledgeIngestionService } from '../knowledge/knowledge.ingestion.service';

/**
 * Pipeline RAG.
 * Passo 2: expõe o índice ingerido. Passo 3: retrieve + resposta com fonte.
 */
@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  constructor(private readonly ingestion: KnowledgeIngestionService) {}

  getIndexedChunkCount(): number {
    return this.ingestion.getChunkCount();
  }

  answer(question: string): Promise<string> {
    void question;
    const chunks = this.ingestion.getChunkCount();
    this.logger.warn(
      `RagService.answer é stub (índice com ${chunks} chunk(s)) — retrieve no passo 3.`,
    );
    return Promise.resolve(
      'RAG retrieve ainda não implementado. Consulte docs/evolucao-assistente.md.',
    );
  }
}
