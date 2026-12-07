import { Injectable, Logger } from '@nestjs/common';

/**
 * Placeholder do cliente Ollama.
 * Compose já sobe o serviço; chat/embeddings entram nos passos 2 e 3.
 */
@Injectable()
export class OllamaService {
  private readonly logger = new Logger(OllamaService.name);
  private readonly baseUrl =
    process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';

  getBaseUrl(): string {
    return this.baseUrl;
  }

  chat(prompt: string): Promise<string> {
    void prompt;
    this.logger.warn(
      `OllamaService é um stub (base=${this.baseUrl}) — chat real no passo 3.`,
    );
    return Promise.resolve('Ollama chat ainda não implementado.');
  }
}
