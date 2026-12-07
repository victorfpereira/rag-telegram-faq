import { Injectable, Logger } from '@nestjs/common';

/**
 * Placeholder do RAG sobre knowledge/*.md.
 * Passo 2: ingestão/chunking/embeddings. Passo 3: retrieve + resposta com fonte.
 */
@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  answer(question: string): Promise<string> {
    void question;
    this.logger.warn('RagService é um stub — RAG real nos passos 2 e 3.');
    return Promise.resolve(
      'RAG ainda não implementado. Consulte docs/evolucao-assistente.md.',
    );
  }
}
